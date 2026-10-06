"""Queries for the Deal Feed. Every list is filtered by dealership ids the caller already resolved."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import and_, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.features.auth.role_model import normalize_role
from app.models.deal_feed import (
    CredLedgerEntry,
    CredRule,
    FeedComment,
    FeedFollow,
    FeedPost,
    FeedReaction,
    FeedSafetyLog,
    FeedTag,
    Recognition,
)
from app.models.company_dna import CompanyDna
from app.models.leads import Lead
from app.models.organizations import Organization
from app.models.gamification import UserGamification
from app.models.profiles import Profile

from .algorithms import cross_visibility_from_settings


def _as_list(ids: tuple[UUID, ...] | list[UUID]) -> list[UUID]:
    return list(ids)


class DealFeedRepository:
    def __init__(self, db: Session):
        self.db = db

    def commit(self) -> None:
        self.db.commit()

    def org(self, org_id: UUID) -> Optional[Organization]:
        return self.db.query(Organization).filter(Organization.id == org_id).first()

    def orgs_by_ids(self, ids: list[UUID]) -> dict[UUID, Organization]:
        if not ids:
            return {}
        rows = self.db.query(Organization).filter(Organization.id.in_(ids)).all()
        return {row.id: row for row in rows}

    def cross_flag(self, org_id: Optional[UUID]) -> bool:
        if org_id is None:
            return False
        org = self.org(org_id)
        if org is None:
            return False
        return cross_visibility_from_settings(org.settings)

    def set_cross_flag(self, org_id: UUID, enabled: bool) -> None:
        org = self.org(org_id)
        if org is None:
            return
        settings = dict(org.settings or {})
        settings["cross_dealership_visibility"] = bool(enabled)
        org.settings = settings
        flag_modified(org, "settings")

    def profile(self, user_id: UUID) -> Optional[Profile]:
        return self.db.query(Profile).filter(Profile.id == user_id).first()

    def profiles_by_ids(self, ids: list[UUID]) -> dict[UUID, Profile]:
        if not ids:
            return {}
        rows = self.db.query(Profile).filter(Profile.id.in_(ids)).all()
        return {row.id: row for row in rows}

    def xp_by_user_ids(self, ids: list[UUID]) -> dict[UUID, int]:
        if not ids:
            return {}
        rows = self.db.query(UserGamification).filter(UserGamification.user_id.in_(ids)).all()
        return {row.user_id: int(row.xp_total or 0) for row in rows}

    def company_names(self, dealership_id: UUID) -> list[str]:
        rows = (
            self.db.query(Lead.company_name)
            .filter(Lead.organization_id == dealership_id, Lead.company_name.isnot(None))
            .distinct()
            .limit(500)
            .all()
        )
        return [row[0] for row in rows if row[0]]

    def lead_in_dealership(self, dealership_id: UUID, lead_id: UUID) -> Optional[Lead]:
        return (
            self.db.query(Lead)
            .filter(Lead.id == lead_id, Lead.organization_id == dealership_id)
            .first()
        )

    def teammates(self, dealership_ids: tuple[UUID, ...]) -> list[Profile]:
        if not dealership_ids:
            return []
        return (
            self.db.query(Profile)
            .filter(Profile.organization_id.in_(_as_list(dealership_ids)))
            .order_by(Profile.full_name.asc(), Profile.id.asc())
            .limit(100)
            .all()
        )

    def search_people(self, dealership_ids: tuple[UUID, ...], needle: str, limit: int = 8) -> list[Profile]:
        if not dealership_ids or not needle:
            return []
        return (
            self.db.query(Profile)
            .filter(
                Profile.organization_id.in_(_as_list(dealership_ids)),
                Profile.full_name.ilike(f"%{needle}%"),
            )
            .order_by(Profile.full_name.asc(), Profile.id.asc())
            .limit(limit)
            .all()
        )

    def profiles_on_floor(self, user_ids: list[UUID], dealership_id: UUID) -> list[Profile]:
        if not user_ids:
            return []
        return (
            self.db.query(Profile)
            .filter(Profile.id.in_(user_ids), Profile.organization_id == dealership_id)
            .all()
        )

    def insert_post(self, **kwargs) -> FeedPost:
        row = FeedPost(**kwargs)
        self.db.add(row)
        self.db.flush()
        return row

    def insert_comment(self, **kwargs) -> FeedComment:
        row = FeedComment(**kwargs)
        self.db.add(row)
        self.db.flush()
        return row

    def add_tags(self, *, post_id: Optional[UUID], comment_id: Optional[UUID], user_ids: list[UUID]) -> None:
        for user_id in user_ids:
            self.db.add(FeedTag(post_id=post_id, comment_id=comment_id, tagged_user_id=user_id))
        if user_ids:
            self.db.flush()

    def tags_for_post(self, post_id: UUID) -> list[FeedTag]:
        return self.db.query(FeedTag).filter(FeedTag.post_id == post_id).all()

    def tags_for_comment(self, comment_id: UUID) -> list[FeedTag]:
        return self.db.query(FeedTag).filter(FeedTag.comment_id == comment_id).all()

    def get_post(self, post_id: UUID) -> Optional[FeedPost]:
        return self.db.query(FeedPost).filter(FeedPost.id == post_id).first()

    def get_comment(self, comment_id: UUID) -> Optional[FeedComment]:
        return self.db.query(FeedComment).filter(FeedComment.id == comment_id).first()

    def delete_post(self, post: FeedPost) -> None:
        comment_ids = [
            row[0] for row in self.db.query(FeedComment.id).filter(FeedComment.post_id == post.id).all()
        ]
        if comment_ids:
            self.db.query(FeedReaction).filter(FeedReaction.comment_id.in_(comment_ids)).delete(
                synchronize_session=False
            )
            self.db.query(FeedTag).filter(FeedTag.comment_id.in_(comment_ids)).delete(synchronize_session=False)
            self.db.query(FeedComment).filter(
                FeedComment.post_id == post.id, FeedComment.parent_comment_id.isnot(None)
            ).delete(synchronize_session=False)
            self.db.query(FeedComment).filter(FeedComment.post_id == post.id).delete(synchronize_session=False)
        self.db.query(FeedReaction).filter(FeedReaction.post_id == post.id).delete(synchronize_session=False)
        self.db.query(FeedTag).filter(FeedTag.post_id == post.id).delete(synchronize_session=False)
        self.db.delete(post)
        self.db.flush()

    def delete_comment(self, comment: FeedComment) -> int:
        children = self.db.query(FeedComment).filter(FeedComment.parent_comment_id == comment.id).all()
        child_ids = [child.id for child in children]
        if child_ids:
            self.db.query(FeedReaction).filter(FeedReaction.comment_id.in_(child_ids)).delete(
                synchronize_session=False
            )
            self.db.query(FeedTag).filter(FeedTag.comment_id.in_(child_ids)).delete(synchronize_session=False)
            self.db.query(FeedComment).filter(FeedComment.id.in_(child_ids)).delete(synchronize_session=False)
        self.db.query(FeedReaction).filter(FeedReaction.comment_id == comment.id).delete(synchronize_session=False)
        self.db.query(FeedTag).filter(FeedTag.comment_id == comment.id).delete(synchronize_session=False)
        self.db.delete(comment)
        self.db.flush()
        return 1 + len(child_ids)

    def list_posts(
        self,
        *,
        dealership_ids: tuple[UUID, ...],
        viewer_id: UUID,
        author_id: Optional[UUID],
        author_ids: Optional[list[UUID]],
        reacted_by: Optional[UUID],
        reaction_types: Optional[tuple[str, ...]],
        cursor_time: Optional[datetime],
        cursor_id: Optional[UUID],
        limit: int,
    ) -> list[FeedPost]:
        if not dealership_ids:
            return []
        query = self.db.query(FeedPost).filter(FeedPost.dealership_id.in_(_as_list(dealership_ids)))
        query = query.filter(or_(FeedPost.safety_status == "approved", FeedPost.author_id == viewer_id))
        if author_id is not None:
            query = query.filter(FeedPost.author_id == author_id)
        if author_ids is not None:
            if not author_ids:
                return []
            query = query.filter(FeedPost.author_id.in_(author_ids))
        if reacted_by is not None:
            marked = self.db.query(FeedReaction.post_id).filter(
                FeedReaction.user_id == reacted_by,
                FeedReaction.post_id.isnot(None),
            )
            if reaction_types:
                marked = marked.filter(FeedReaction.reaction_type.in_(list(reaction_types)))
            query = query.filter(FeedPost.id.in_(marked.subquery()))
        if cursor_time is not None and cursor_id is not None:
            query = query.filter(
                or_(
                    FeedPost.created_at < cursor_time,
                    and_(FeedPost.created_at == cursor_time, FeedPost.id < cursor_id),
                )
            )
        return query.order_by(FeedPost.created_at.desc(), FeedPost.id.desc()).limit(limit).all()

    def list_comments(
        self,
        *,
        post_id: UUID,
        viewer_id: UUID,
        cursor_time: Optional[datetime],
        cursor_id: Optional[UUID],
        limit: int,
    ) -> list[FeedComment]:
        query = self.db.query(FeedComment).filter(FeedComment.post_id == post_id)
        query = query.filter(or_(FeedComment.safety_status == "approved", FeedComment.author_id == viewer_id))
        if cursor_time is not None and cursor_id is not None:
            query = query.filter(
                or_(
                    FeedComment.created_at < cursor_time,
                    and_(FeedComment.created_at == cursor_time, FeedComment.id < cursor_id),
                )
            )
        return query.order_by(FeedComment.created_at.asc(), FeedComment.id.asc()).limit(limit).all()

    def my_post_reactions(self, user_id: UUID, post_ids: list[UUID]) -> dict[UUID, list[str]]:
        if not post_ids:
            return {}
        rows = (
            self.db.query(FeedReaction.post_id, FeedReaction.reaction_type)
            .filter(FeedReaction.user_id == user_id, FeedReaction.post_id.in_(post_ids))
            .all()
        )
        found: dict[UUID, list[str]] = {post_id: [] for post_id in post_ids}
        for post_id, kind in rows:
            if post_id is not None:
                found.setdefault(post_id, []).append(kind)
        return found

    def find_reaction(self, post_id: UUID, user_id: UUID, reaction_type: str) -> Optional[FeedReaction]:
        return (
            self.db.query(FeedReaction)
            .filter(
                FeedReaction.post_id == post_id,
                FeedReaction.user_id == user_id,
                FeedReaction.reaction_type == reaction_type,
            )
            .first()
        )

    def insert_reaction(self, **kwargs) -> FeedReaction:
        row = FeedReaction(**kwargs)
        self.db.add(row)
        self.db.flush()
        return row

    def delete_reaction(self, row: FeedReaction) -> None:
        self.db.delete(row)
        self.db.flush()

    def adjust_reaction_count(self, post: FeedPost, reaction_type: str, delta: int) -> None:
        counts = dict(post.reaction_counts or {})
        counts[reaction_type] = max(0, int(counts.get(reaction_type) or 0) + delta)
        post.reaction_counts = counts
        flag_modified(post, "reaction_counts")

    def followee_ids(self, follower_id: UUID) -> list[UUID]:
        rows = self.db.query(FeedFollow.followee_id).filter(FeedFollow.follower_id == follower_id).all()
        return [row[0] for row in rows]

    def company_dna_for(self, organization_id: UUID) -> Optional[CompanyDna]:
        return self.db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()

    def follow_exists(self, follower_id: UUID, followee_id: UUID) -> bool:
        row = (
            self.db.query(FeedFollow)
            .filter(FeedFollow.follower_id == follower_id, FeedFollow.followee_id == followee_id)
            .first()
        )
        return row is not None

    def insert_follow(self, follower_id: UUID, followee_id: UUID, dealership_id: UUID) -> None:
        try:
            with self.db.begin_nested():
                self.db.add(
                    FeedFollow(follower_id=follower_id, followee_id=followee_id, dealership_id=dealership_id)
                )
                self.db.flush()
        except IntegrityError:
            return

    def delete_follow(self, follower_id: UUID, followee_id: UUID) -> None:
        (
            self.db.query(FeedFollow)
            .filter(FeedFollow.follower_id == follower_id, FeedFollow.followee_id == followee_id)
            .delete(synchronize_session=False)
        )

    def followers(self, followee_id: UUID, dealership_id: UUID) -> list[Profile]:
        rows = (
            self.db.query(Profile)
            .join(FeedFollow, FeedFollow.follower_id == Profile.id)
            .filter(FeedFollow.followee_id == followee_id, FeedFollow.dealership_id == dealership_id)
            .all()
        )
        return rows

    def rule_overrides(self, dealership_id: UUID) -> dict[str, int]:
        rows = self.db.query(CredRule).filter(CredRule.dealership_id == dealership_id).all()
        return {row.action_type: int(row.points) for row in rows}

    def insert_ledger(
        self,
        *,
        user_id: UUID,
        dealership_id: UUID,
        delta: int,
        source_type: str,
        source_id: Optional[UUID],
        reason: str,
        idempotency_key: str,
    ) -> Optional[CredLedgerEntry]:
        existing = (
            self.db.query(CredLedgerEntry)
            .filter(CredLedgerEntry.idempotency_key == idempotency_key)
            .first()
        )
        if existing is not None:
            return None
        row = CredLedgerEntry(
            user_id=user_id,
            dealership_id=dealership_id,
            delta=delta,
            source_type=source_type,
            source_id=source_id,
            reason=reason,
            idempotency_key=idempotency_key,
        )
        try:
            with self.db.begin_nested():
                self.db.add(row)
                self.db.flush()
        except IntegrityError:
            return None
        return row

    def cred_total(self, user_id: UUID) -> int:
        total = (
            self.db.query(func.coalesce(func.sum(CredLedgerEntry.delta), 0))
            .filter(CredLedgerEntry.user_id == user_id)
            .scalar()
        )
        return int(total or 0)

    def ledger_entries(self, user_id: UUID, limit: int = 20) -> list[CredLedgerEntry]:
        return (
            self.db.query(CredLedgerEntry)
            .filter(CredLedgerEntry.user_id == user_id)
            .order_by(CredLedgerEntry.created_at.desc(), CredLedgerEntry.id.desc())
            .limit(limit)
            .all()
        )

    def milestone_types(self, post_id: UUID) -> set[str]:
        prefix = f"milestone:{post_id}:"
        rows = (
            self.db.query(CredLedgerEntry.idempotency_key)
            .filter(CredLedgerEntry.idempotency_key.like(prefix + "%"))
            .all()
        )
        return {row[0].rsplit(":", 1)[-1] for row in rows}

    def engagement_dates(self, user_id: UUID, start: date) -> set[date]:
        start_dt = datetime.combine(start, datetime.min.time(), tzinfo=timezone.utc)
        found: set[date] = set()
        queries = (
            self.db.query(FeedPost.created_at).filter(FeedPost.author_id == user_id, FeedPost.created_at >= start_dt),
            self.db.query(FeedComment.created_at).filter(
                FeedComment.author_id == user_id, FeedComment.created_at >= start_dt
            ),
            self.db.query(FeedReaction.created_at).filter(
                FeedReaction.user_id == user_id, FeedReaction.created_at >= start_dt
            ),
        )
        for query in queries:
            for (created,) in query.all():
                if created is None:
                    continue
                if created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
                found.add(created.astimezone(timezone.utc).date())
        return found

    def recognition_by_client_key(self, client_key: str) -> Optional[Recognition]:
        return self.db.query(Recognition).filter(Recognition.client_key == client_key).first()

    def insert_recognition(self, **kwargs) -> Recognition:
        row = Recognition(**kwargs)
        self.db.add(row)
        self.db.flush()
        return row

    def recognitions_since(
        self, dealership_ids: tuple[UUID, ...], since: datetime, limit: int
    ) -> list[Recognition]:
        if not dealership_ids:
            return []
        return (
            self.db.query(Recognition)
            .filter(Recognition.dealership_id.in_(_as_list(dealership_ids)), Recognition.created_at >= since)
            .order_by(Recognition.created_at.desc())
            .limit(limit)
            .all()
        )

    def flagged_posts(self, dealership_ids: tuple[UUID, ...]) -> list[FeedPost]:
        if not dealership_ids:
            return []
        return (
            self.db.query(FeedPost)
            .filter(FeedPost.dealership_id.in_(_as_list(dealership_ids)), FeedPost.safety_status == "flagged")
            .limit(100)
            .all()
        )

    def flagged_comments(self, dealership_ids: tuple[UUID, ...]) -> list[FeedComment]:
        if not dealership_ids:
            return []
        return (
            self.db.query(FeedComment)
            .filter(FeedComment.dealership_id.in_(_as_list(dealership_ids)), FeedComment.safety_status == "flagged")
            .limit(100)
            .all()
        )

    def staff_profiles(self, dealership_id: UUID) -> list[Profile]:
        org = self.org(dealership_id)
        ids = [dealership_id]
        if org and org.parent_id:
            ids.append(org.parent_id)
        rows = self.db.query(Profile).filter(Profile.organization_id.in_(ids)).all()
        staff: list[Profile] = []
        for profile in rows:
            role = normalize_role(profile.role)
            if role == "admin" and profile.organization_id == dealership_id:
                staff.append(profile)
            elif role == "owner" and profile.organization_id in ids:
                staff.append(profile)
        return staff

    def add_safety_log(self, target_type: str, target_id: UUID, input_text: str, output: dict) -> None:
        self.db.add(
            FeedSafetyLog(
                target_type=target_type,
                target_id=target_id,
                input_text=input_text or "",
                output=output,
            )
        )
        self.db.flush()
