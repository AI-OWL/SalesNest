"""Queries for the Deal Feed. Every list is filtered by dealership ids the caller already resolved."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import (
    Select,
    and_,
    case,
    desc,
    exists,
    func,
    literal,
    or_,
    select,
    text,
    tuple_,
    update,
)
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.models.company_dna import CompanyDna
from app.models.deal_feed import (
    CredLedgerEntry,
    CredRule,
    EntityFollow,
    FeedComment,
    FeedNotification,
    FeedPost,
    FeedReaction,
    FeedReport,
    FeedSafetyLog,
    FeedShare,
    FeedTag,
    PostEntityTag,
    PostHashtag,
    PostMedia,
    Recognition,
    UserTenantRole,
)
from app.models.gamification import UserGamification
from app.models.leads import Lead
from app.models.organizations import Organization
from app.models.profiles import Profile


def _as_list(ids: tuple[UUID, ...] | list[UUID]) -> list[UUID]:
    return list(ids)


class DealFeedRepository:
    def __init__(self, db: Session):
        self.db = db

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()

    def org(self, org_id: UUID) -> Optional[Organization]:
        return self.db.query(Organization).filter(Organization.id == org_id).first()

    def orgs_by_ids(self, ids: list[UUID]) -> dict[UUID, Organization]:
        if not ids:
            return {}
        rows = self.db.query(Organization).filter(Organization.id.in_(ids)).all()
        return {row.id: row for row in rows}

    def tenant_ids_for(self, user_id: UUID) -> list[UUID]:
        """Read on every request. Never cached on the session or token."""
        rows = (
            self.db.query(UserTenantRole.tenant_id).filter(UserTenantRole.user_id == user_id).all()
        )
        return [row[0] for row in rows]

    def _members_of(
        self, dealership_ids: list[UUID], roles: Optional[tuple[str, ...]] = None
    ) -> Select:
        query = select(UserTenantRole.user_id).where(UserTenantRole.tenant_id.in_(dealership_ids))
        if roles:
            query = query.where(UserTenantRole.role.in_(list(roles)))
        return query

    def media_for_posts(self, post_ids: list[UUID]) -> dict[UUID, list[PostMedia]]:
        """One query for a whole page of Drops."""
        if not post_ids:
            return {}
        rows = (
            self.db.query(PostMedia)
            .filter(PostMedia.post_id.in_(post_ids))
            .order_by(PostMedia.post_id, PostMedia.order_index.asc())
            .all()
        )
        found: dict[UUID, list[PostMedia]] = {post_id: [] for post_id in post_ids}
        for row in rows:
            found.setdefault(row.post_id, []).append(row)
        return found

    def insert_media(self, post_id: UUID, items: list[dict]) -> None:
        for item in items:
            self.db.add(PostMedia(post_id=post_id, **item))
        if items:
            self.db.flush()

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
            .filter(Profile.id.in_(self._members_of(_as_list(dealership_ids))))
            .order_by(Profile.full_name.asc(), Profile.id.asc())
            .limit(100)
            .all()
        )

    def recent_drop_counts(
        self, dealership_ids: tuple[UUID, ...], since: datetime
    ) -> dict[UUID, int]:
        if not dealership_ids:
            return {}
        rows = (
            self.db.query(FeedPost.author_id, func.count(FeedPost.id))
            .filter(
                FeedPost.dealership_id.in_(_as_list(dealership_ids)),
                FeedPost.is_deleted.is_(False),
                FeedPost.safety_status == "approved",
                FeedPost.created_at >= since,
            )
            .group_by(FeedPost.author_id)
            .all()
        )
        return {author_id: int(count) for author_id, count in rows}

    def search_people(
        self, dealership_ids: tuple[UUID, ...], needle: str, limit: int = 8
    ) -> list[Profile]:
        if not dealership_ids or not needle:
            return []
        return (
            self.db.query(Profile)
            .filter(
                Profile.id.in_(self._members_of(_as_list(dealership_ids))),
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
            .filter(Profile.id.in_(user_ids), Profile.id.in_(self._members_of([dealership_id])))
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

    def add_tags(
        self, *, post_id: Optional[UUID], comment_id: Optional[UUID], user_ids: list[UUID]
    ) -> None:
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
            row[0]
            for row in self.db.query(FeedComment.id).filter(FeedComment.post_id == post.id).all()
        ]
        if comment_ids:
            self.db.query(FeedReaction).filter(FeedReaction.comment_id.in_(comment_ids)).delete(
                synchronize_session=False
            )
            self.db.query(FeedTag).filter(FeedTag.comment_id.in_(comment_ids)).delete(
                synchronize_session=False
            )
            self.db.query(FeedComment).filter(
                FeedComment.post_id == post.id, FeedComment.parent_comment_id.isnot(None)
            ).delete(synchronize_session=False)
            self.db.query(FeedComment).filter(FeedComment.post_id == post.id).delete(
                synchronize_session=False
            )
        self.db.query(FeedReaction).filter(FeedReaction.post_id == post.id).delete(
            synchronize_session=False
        )
        self.db.query(FeedTag).filter(FeedTag.post_id == post.id).delete(synchronize_session=False)
        self.db.query(PostMedia).filter(PostMedia.post_id == post.id).delete(
            synchronize_session=False
        )
        self.db.delete(post)
        self.db.flush()

    def soft_delete_comment(self, comment: FeedComment, actor_id: UUID, now: datetime) -> None:
        """Never a hard delete: Replies under it keep their parent and their place in the Thread."""
        comment.is_deleted = True
        comment.deleted_at = now
        comment.deleted_by = actor_id
        self.db.flush()

    def list_posts(
        self,
        *,
        dealership_ids: tuple[UUID, ...],
        viewer_id: UUID,
        author_id: Optional[UUID],
        author_ids: Optional[list[UUID]],
        reacted_by: Optional[UUID],
        followed_entities: Optional[list[tuple[str, str]]] = None,
        tagged_entity: Optional[tuple[str, str]] = None,
        hashtag: Optional[str] = None,
        reaction_types: Optional[tuple[str, ...]],
        cursor_time: Optional[datetime],
        cursor_id: Optional[UUID],
        limit: int,
        news_ref: Optional[tuple[str, UUID]] = None,
    ) -> list[FeedPost]:
        if not dealership_ids:
            return []
        query = self.db.query(FeedPost).filter(FeedPost.dealership_id.in_(_as_list(dealership_ids)))
        if news_ref is not None:
            query = query.filter(getattr(FeedPost, news_ref[0]) == news_ref[1])
        query = query.filter(FeedPost.is_deleted.is_(False))
        query = query.filter(
            or_(FeedPost.safety_status == "approved", FeedPost.author_id == viewer_id)
        )
        if tagged_entity is not None:
            query = query.filter(
                exists().where(
                    PostEntityTag.post_id == FeedPost.id,
                    PostEntityTag.entity_type == tagged_entity[0],
                    PostEntityTag.entity_id == tagged_entity[1],
                )
            )
        if hashtag is not None:
            query = query.filter(
                exists().where(PostHashtag.post_id == FeedPost.id, PostHashtag.hashtag == hashtag)
            )
        if author_id is not None:
            query = query.filter(FeedPost.author_id == author_id)
        if author_ids is not None or followed_entities is not None:
            matches = []
            if author_ids:
                matches.append(FeedPost.author_id.in_(author_ids))
            if followed_entities:
                matches.append(
                    exists().where(
                        PostEntityTag.post_id == FeedPost.id,
                        tuple_(PostEntityTag.entity_type, PostEntityTag.entity_id).in_(
                            followed_entities
                        ),
                    )
                )
            if not matches:
                return []
            query = query.filter(or_(*matches))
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
        child = aliased(FeedComment)
        has_children = exists().where(child.parent_comment_id == FeedComment.id)
        query = self.db.query(FeedComment).filter(FeedComment.post_id == post_id)
        query = query.filter(
            or_(FeedComment.safety_status == "approved", FeedComment.author_id == viewer_id)
        )
        query = query.filter(or_(FeedComment.is_deleted.is_(False), has_children))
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

    def find_reaction(
        self, post_id: UUID, user_id: UUID, reaction_type: str
    ) -> Optional[FeedReaction]:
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

    def insert_like(
        self, *, user_id: UUID, post_id: Optional[UUID], comment_id: Optional[UUID]
    ) -> bool:
        """Idempotent. The partial unique indexes on reactions turn a second Like into a no-op."""
        result = self.db.execute(
            pg_insert(FeedReaction)
            .values(user_id=user_id, post_id=post_id, comment_id=comment_id, reaction_type="like")
            .on_conflict_do_nothing()
        )
        return bool(result.rowcount)

    def delete_like(
        self, *, user_id: UUID, post_id: Optional[UUID], comment_id: Optional[UUID]
    ) -> None:
        query = self.db.query(FeedReaction).filter(
            FeedReaction.user_id == user_id, FeedReaction.reaction_type == "like"
        )
        if post_id is not None:
            query = query.filter(FeedReaction.post_id == post_id)
        else:
            query = query.filter(FeedReaction.comment_id == comment_id)
        query.delete(synchronize_session=False)

    def reaction_counts_for(
        self, post_ids: list[UUID], kinds: tuple[str, ...]
    ) -> dict[UUID, dict[str, int]]:
        """COUNT(*) per Drop and kind. One query for a page."""
        if not post_ids:
            return {}
        rows = (
            self.db.query(FeedReaction.post_id, FeedReaction.reaction_type, func.count())
            .filter(FeedReaction.post_id.in_(post_ids), FeedReaction.reaction_type.in_(list(kinds)))
            .group_by(FeedReaction.post_id, FeedReaction.reaction_type)
            .all()
        )
        found: dict[UUID, dict[str, int]] = {post_id: {} for post_id in post_ids}
        for post_id, kind, count in rows:
            found.setdefault(post_id, {})[kind] = int(count)
        return found

    def reply_counts_for(self, post_ids: list[UUID]) -> dict[UUID, int]:
        """Live, approved Replies only. Removed placeholders do not count."""
        if not post_ids:
            return {}
        rows = (
            self.db.query(FeedComment.post_id, func.count())
            .filter(
                FeedComment.post_id.in_(post_ids),
                FeedComment.safety_status == "approved",
                FeedComment.is_deleted.is_(False),
            )
            .group_by(FeedComment.post_id)
            .all()
        )
        return {post_id: int(count) for post_id, count in rows}

    def comment_like_counts(self, comment_ids: list[UUID]) -> dict[UUID, int]:
        if not comment_ids:
            return {}
        rows = (
            self.db.query(FeedReaction.comment_id, func.count())
            .filter(FeedReaction.comment_id.in_(comment_ids), FeedReaction.reaction_type == "like")
            .group_by(FeedReaction.comment_id)
            .all()
        )
        return {comment_id: int(count) for comment_id, count in rows}

    def my_comment_likes(self, user_id: UUID, comment_ids: list[UUID]) -> set[UUID]:
        if not comment_ids:
            return set()
        rows = (
            self.db.query(FeedReaction.comment_id)
            .filter(
                FeedReaction.user_id == user_id,
                FeedReaction.comment_id.in_(comment_ids),
                FeedReaction.reaction_type == "like",
            )
            .all()
        )
        return {row[0] for row in rows}

    def insert_share(self, *, post_id: UUID, sharer_id: UUID, quote_comment: Optional[str]) -> bool:
        """Idempotent. A second Share keeps the first row and its quote untouched."""
        result = self.db.execute(
            pg_insert(FeedShare)
            .values(post_id=post_id, sharer_id=sharer_id, quote_comment=quote_comment)
            .on_conflict_do_nothing(index_elements=["post_id", "sharer_id"])
        )
        return bool(result.rowcount)

    def get_share(self, post_id: UUID, sharer_id: UUID) -> Optional[FeedShare]:
        return (
            self.db.query(FeedShare)
            .filter(FeedShare.post_id == post_id, FeedShare.sharer_id == sharer_id)
            .first()
        )

    def delete_share(self, post_id: UUID, sharer_id: UUID) -> None:
        self.db.query(FeedShare).filter(
            FeedShare.post_id == post_id, FeedShare.sharer_id == sharer_id
        ).delete(synchronize_session=False)

    def share_counts_for(self, post_ids: list[UUID]) -> dict[UUID, int]:
        if not post_ids:
            return {}
        rows = (
            self.db.query(FeedShare.post_id, func.count())
            .filter(FeedShare.post_id.in_(post_ids))
            .group_by(FeedShare.post_id)
            .all()
        )
        return {post_id: int(count) for post_id, count in rows}

    def my_shares(self, user_id: UUID, post_ids: list[UUID]) -> dict[UUID, FeedShare]:
        if not post_ids:
            return {}
        rows = (
            self.db.query(FeedShare)
            .filter(FeedShare.sharer_id == user_id, FeedShare.post_id.in_(post_ids))
            .all()
        )
        return {row.post_id: row for row in rows}

    def shares_by(
        self, *, sharer_id: UUID, dealership_ids: tuple[UUID, ...], limit: int
    ) -> list[tuple[FeedShare, FeedPost]]:
        """Only Shares of approved Drops on dealers the viewer can already read."""
        if not dealership_ids:
            return []
        return (
            self.db.query(FeedShare, FeedPost)
            .join(FeedPost, FeedPost.id == FeedShare.post_id)
            .filter(
                FeedShare.sharer_id == sharer_id,
                FeedPost.dealership_id.in_(_as_list(dealership_ids)),
                FeedPost.safety_status == "approved",
                FeedPost.is_deleted.is_(False),
            )
            .order_by(FeedShare.created_at.desc(), FeedShare.id.desc())
            .limit(limit)
            .all()
        )

    def followed_entities(self, follower_id: UUID) -> list[tuple[str, str]]:
        rows = (
            self.db.query(EntityFollow.entity_type, EntityFollow.entity_id)
            .filter(
                EntityFollow.follower_id == follower_id,
                EntityFollow.entity_type.in_(["company", "domain"]),
            )
            .limit(500)
            .all()
        )
        return [(entity_type, entity_id) for entity_type, entity_id in rows]

    def insert_entity_tags(self, post_id: UUID, tags: list[tuple[str, str]]) -> None:
        for entity_type, entity_id in tags:
            self.db.add(
                PostEntityTag(post_id=post_id, entity_type=entity_type, entity_id=entity_id)
            )
        if tags:
            self.db.flush()

    def entity_tags_for_posts(self, post_ids: list[UUID]) -> dict[UUID, list[tuple[str, str]]]:
        if not post_ids:
            return {}
        rows = (
            self.db.query(PostEntityTag.post_id, PostEntityTag.entity_type, PostEntityTag.entity_id)
            .filter(PostEntityTag.post_id.in_(post_ids))
            .order_by(PostEntityTag.post_id, PostEntityTag.created_at, PostEntityTag.entity_id)
            .all()
        )
        found: dict[UUID, list[tuple[str, str]]] = {post_id: [] for post_id in post_ids}
        for post_id, entity_type, entity_id in rows:
            found.setdefault(post_id, []).append((entity_type, entity_id))
        return found

    def search_posts(
        self, *, dealership_ids: tuple[UUID, ...], viewer_id: UUID, needle: str, limit: int
    ) -> list[FeedPost]:
        """Dealer scope first, then the text match. Ranked by ts_rank, newest first on ties."""
        if not dealership_ids or not needle:
            return []
        ts_query = func.plainto_tsquery("english", needle)
        rank = func.ts_rank(FeedPost.search_vector, ts_query)
        return (
            self.db.query(FeedPost)
            .filter(FeedPost.dealership_id.in_(_as_list(dealership_ids)))
            .filter(FeedPost.is_deleted.is_(False))
            .filter(or_(FeedPost.safety_status == "approved", FeedPost.author_id == viewer_id))
            .filter(FeedPost.search_vector.op("@@")(ts_query))
            .order_by(desc(rank), FeedPost.created_at.desc(), FeedPost.id.desc())
            .limit(limit)
            .all()
        )

    def trending_entities(
        self, *, dealership_ids: tuple[UUID, ...], since: datetime, limit: int
    ) -> list[tuple[str, str, int]]:
        """One live GROUP BY over approved Drops on the caller's dealers. No cache."""
        if not dealership_ids:
            return []
        mentions = func.count(func.distinct(PostEntityTag.post_id))
        rows = (
            self.db.query(PostEntityTag.entity_type, PostEntityTag.entity_id, mentions)
            .join(FeedPost, FeedPost.id == PostEntityTag.post_id)
            .filter(
                FeedPost.dealership_id.in_(_as_list(dealership_ids)),
                FeedPost.safety_status == "approved",
                FeedPost.is_deleted.is_(False),
                FeedPost.created_at >= since,
            )
            .group_by(PostEntityTag.entity_type, PostEntityTag.entity_id)
            .order_by(desc(mentions), PostEntityTag.entity_id.asc())
            .limit(limit)
            .all()
        )
        return [(entity_type, entity_id, int(count)) for entity_type, entity_id, count in rows]

    def followee_ids(self, follower_id: UUID) -> list[UUID]:
        rows = (
            self.db.query(EntityFollow.entity_id)
            .filter(EntityFollow.follower_id == follower_id, EntityFollow.entity_type == "user")
            .all()
        )
        found: list[UUID] = []
        for (raw,) in rows:
            try:
                found.append(UUID(raw))
            except ValueError:
                continue
        return found

    def company_dna_for(self, organization_id: UUID) -> Optional[CompanyDna]:
        return (
            self.db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        )

    def follow_exists(self, follower_id: UUID, entity_type: str, entity_id: str) -> bool:
        return self.get_follow(follower_id, entity_type, entity_id) is not None

    def get_follow(
        self, follower_id: UUID, entity_type: str, entity_id: str
    ) -> Optional[EntityFollow]:
        return (
            self.db.query(EntityFollow)
            .filter(
                EntityFollow.follower_id == follower_id,
                EntityFollow.entity_type == entity_type,
                EntityFollow.entity_id == entity_id,
            )
            .first()
        )

    def insert_follow(self, follower_id: UUID, entity_type: str, entity_id: str) -> bool:
        """Idempotent. A second Track of the same thing is a no-op, not an error. True if new."""
        result = self.db.execute(
            pg_insert(EntityFollow)
            .values(follower_id=follower_id, entity_type=entity_type, entity_id=entity_id)
            .on_conflict_do_nothing(index_elements=["follower_id", "entity_type", "entity_id"])
        )
        return bool(result.rowcount)

    def delete_follow(self, follower_id: UUID, entity_type: str, entity_id: str) -> None:
        (
            self.db.query(EntityFollow)
            .filter(
                EntityFollow.follower_id == follower_id,
                EntityFollow.entity_type == entity_type,
                EntityFollow.entity_id == entity_id,
            )
            .delete(synchronize_session=False)
        )

    def follows_of(self, follower_id: UUID) -> list[EntityFollow]:
        return (
            self.db.query(EntityFollow)
            .filter(EntityFollow.follower_id == follower_id)
            .order_by(
                EntityFollow.created_at.desc(), EntityFollow.entity_type, EntityFollow.entity_id
            )
            .limit(500)
            .all()
        )

    def tenant_roles_for(self, user_id: UUID) -> list[tuple[UUID, str]]:
        rows = (
            self.db.query(UserTenantRole.tenant_id, UserTenantRole.role)
            .filter(UserTenantRole.user_id == user_id)
            .all()
        )
        return [(row[0], row[1]) for row in rows]

    def parents_of(self, dealership_ids: list[UUID]) -> dict[UUID, Optional[UUID]]:
        return {org_id: org.parent_id for org_id, org in self.orgs_by_ids(dealership_ids).items()}

    def followers(self, followee_id: UUID, dealership_id: UUID) -> list[Profile]:
        """Only followers who can read this dealer hear about a Drop on it."""
        rows = (
            self.db.query(Profile)
            .join(EntityFollow, EntityFollow.follower_id == Profile.id)
            .filter(
                EntityFollow.entity_type == "user",
                EntityFollow.entity_id == str(followee_id),
                Profile.id.in_(self._members_of([dealership_id])),
            )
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
            self.db.query(FeedPost.created_at).filter(
                FeedPost.author_id == user_id, FeedPost.created_at >= start_dt
            ),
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
            .filter(
                Recognition.dealership_id.in_(_as_list(dealership_ids)),
                Recognition.created_at >= since,
            )
            .order_by(Recognition.created_at.desc())
            .limit(limit)
            .all()
        )

    def flagged_posts(self, dealership_ids: tuple[UUID, ...]) -> list[FeedPost]:
        if not dealership_ids:
            return []
        return (
            self.db.query(FeedPost)
            .filter(
                FeedPost.dealership_id.in_(_as_list(dealership_ids)),
                FeedPost.safety_status == "flagged",
                FeedPost.is_deleted.is_(False),
            )
            .limit(100)
            .all()
        )

    def flagged_comments(self, dealership_ids: tuple[UUID, ...]) -> list[FeedComment]:
        if not dealership_ids:
            return []
        return (
            self.db.query(FeedComment)
            .filter(
                FeedComment.dealership_id.in_(_as_list(dealership_ids)),
                FeedComment.safety_status == "flagged",
                FeedComment.is_deleted.is_(False),
            )
            .limit(100)
            .all()
        )

    def staff_profiles(self, dealership_id: UUID) -> list[Profile]:
        """Managers and owners who sit on this dealer."""
        return (
            self.db.query(Profile)
            .filter(Profile.id.in_(self._members_of([dealership_id], ("manager", "owner"))))
            .all()
        )

    def add_safety_log(
        self, target_type: str, target_id: UUID, input_text: str, output: dict
    ) -> None:
        self.db.add(
            FeedSafetyLog(
                target_type=target_type,
                target_id=target_id,
                input_text=input_text or "",
                output=output,
            )
        )
        self.db.flush()

    # Segment 05 ---------------------------------------------------------------------------

    def lock_and_count_recent_posts(self, author_id: UUID, since: datetime) -> int:
        """Serializes one person's publishes for this transaction, then counts the live window.

        The advisory lock makes two simultaneous requests count each other, on any number of
        API processes. It is released at commit or rollback.
        """
        self.db.execute(
            select(func.pg_advisory_xact_lock(func.hashtext(f"flock_post_rate:{author_id}")))
        )
        total = (
            self.db.query(func.count(FeedPost.id))
            .filter(FeedPost.author_id == author_id, FeedPost.created_at >= since)
            .scalar()
        )
        return int(total or 0)

    def profiles_by_handles(self, handles: list[str]) -> list[Profile]:
        if not handles:
            return []
        return self.db.query(Profile).filter(Profile.handle.in_(handles)).all()

    def members_of_dealer(self, user_ids: list[UUID], dealership_id: UUID) -> set[UUID]:
        if not user_ids:
            return set()
        rows = (
            self.db.query(UserTenantRole.user_id)
            .filter(UserTenantRole.user_id.in_(user_ids), UserTenantRole.tenant_id == dealership_id)
            .all()
        )
        return {row[0] for row in rows}

    def mentions_for_posts(self, post_ids: list[UUID]) -> dict[UUID, list[tuple[UUID, str]]]:
        if not post_ids:
            return {}
        rows = (
            self.db.query(FeedTag.post_id, Profile.id, Profile.handle)
            .join(Profile, Profile.id == FeedTag.tagged_user_id)
            .filter(FeedTag.post_id.in_(post_ids), Profile.handle.isnot(None))
            .all()
        )
        found: dict[UUID, list[tuple[UUID, str]]] = {post_id: [] for post_id in post_ids}
        for post_id, user_id, handle in rows:
            found.setdefault(post_id, []).append((user_id, handle))
        return found

    def mentions_for_comments(self, comment_ids: list[UUID]) -> dict[UUID, list[tuple[UUID, str]]]:
        if not comment_ids:
            return {}
        rows = (
            self.db.query(FeedTag.comment_id, Profile.id, Profile.handle)
            .join(Profile, Profile.id == FeedTag.tagged_user_id)
            .filter(FeedTag.comment_id.in_(comment_ids), Profile.handle.isnot(None))
            .all()
        )
        found: dict[UUID, list[tuple[UUID, str]]] = {comment_id: [] for comment_id in comment_ids}
        for comment_id, user_id, handle in rows:
            found.setdefault(comment_id, []).append((user_id, handle))
        return found

    def insert_hashtags(self, post_id: UUID, hashtags: list[str]) -> None:
        for tag in hashtags:
            self.db.add(PostHashtag(post_id=post_id, hashtag=tag))
        if hashtags:
            self.db.flush()

    def trending_hashtags(
        self, *, dealership_ids: tuple[UUID, ...], since: datetime, limit: int
    ) -> list[tuple[str, int]]:
        if not dealership_ids:
            return []
        mentions = func.count(func.distinct(PostHashtag.post_id))
        rows = (
            self.db.query(PostHashtag.hashtag, mentions)
            .join(FeedPost, FeedPost.id == PostHashtag.post_id)
            .filter(
                FeedPost.dealership_id.in_(_as_list(dealership_ids)),
                FeedPost.safety_status == "approved",
                FeedPost.is_deleted.is_(False),
                FeedPost.created_at >= since,
            )
            .group_by(PostHashtag.hashtag)
            .order_by(desc(mentions), PostHashtag.hashtag.asc())
            .limit(limit)
            .all()
        )
        return [(tag, int(count)) for tag, count in rows]

    def hub_mention_count(
        self,
        *,
        dealership_ids: tuple[UUID, ...],
        entity_type: str,
        entity_id: str,
        since: datetime,
    ) -> int:
        """Approved, live Drops on the viewer's dealers that carry this tag in the window."""
        if not dealership_ids:
            return 0
        if entity_type == "hashtag":
            tagged = exists().where(
                PostHashtag.post_id == FeedPost.id, PostHashtag.hashtag == entity_id
            )
        else:
            tagged = exists().where(
                PostEntityTag.post_id == FeedPost.id,
                PostEntityTag.entity_type == entity_type,
                PostEntityTag.entity_id == entity_id,
            )
        total = (
            self.db.query(func.count(FeedPost.id))
            .filter(
                FeedPost.dealership_id.in_(_as_list(dealership_ids)),
                FeedPost.safety_status == "approved",
                FeedPost.is_deleted.is_(False),
                FeedPost.created_at >= since,
                tagged,
            )
            .scalar()
        )
        return int(total or 0)

    def for_you_posts(
        self,
        *,
        dealership_ids: tuple[UUID, ...],
        now: datetime,
        since: datetime,
        followee_ids: list[UUID],
        followed_entities: list[tuple[str, str]],
        trending: list[tuple[str, str]],
        limit: int,
    ) -> list[FeedPost]:
        """One ranked query. Dealer scope and the time window come first; scoring only orders them.

        score = recency + engagement + tracked boost + trend boost, with the weights named in
        algorithms.py (FOR_YOU_*). Engagement counts are grouped over this window only.
        """
        if not dealership_ids:
            return []
        from .algorithms import (
            FOR_YOU_LIKE_WEIGHT,
            FOR_YOU_RECENCY_PER_HOUR,
            FOR_YOU_REPLY_WEIGHT,
            FOR_YOU_SHARE_WEIGHT,
            FOR_YOU_TRACKED_BOOST,
            FOR_YOU_TREND_BOOST,
        )

        scoped = and_(
            FeedPost.dealership_id.in_(_as_list(dealership_ids)),
            FeedPost.safety_status == "approved",
            FeedPost.is_deleted.is_(False),
            FeedPost.created_at >= since,
        )
        candidates = select(FeedPost.id).where(scoped)
        likes = (
            select(FeedReaction.post_id.label("post_id"), func.count().label("n"))
            .where(FeedReaction.reaction_type == "like", FeedReaction.post_id.in_(candidates))
            .group_by(FeedReaction.post_id)
            .subquery("likes")
        )
        replies = (
            select(FeedComment.post_id.label("post_id"), func.count().label("n"))
            .where(
                FeedComment.safety_status == "approved",
                FeedComment.is_deleted.is_(False),
                FeedComment.post_id.in_(candidates),
            )
            .group_by(FeedComment.post_id)
            .subquery("replies")
        )
        shares = (
            select(FeedShare.post_id.label("post_id"), func.count().label("n"))
            .where(FeedShare.post_id.in_(candidates))
            .group_by(FeedShare.post_id)
            .subquery("shares")
        )
        tracked_terms = []
        if followee_ids:
            tracked_terms.append(FeedPost.author_id.in_(followee_ids))
        if followed_entities:
            tracked_terms.append(
                exists().where(
                    PostEntityTag.post_id == FeedPost.id,
                    tuple_(PostEntityTag.entity_type, PostEntityTag.entity_id).in_(
                        followed_entities
                    ),
                )
            )
        tracked = (
            case((or_(*tracked_terms), literal(FOR_YOU_TRACKED_BOOST)), else_=literal(0))
            if tracked_terms
            else literal(0)
        )
        trend = (
            case(
                (
                    exists().where(
                        PostEntityTag.post_id == FeedPost.id,
                        tuple_(PostEntityTag.entity_type, PostEntityTag.entity_id).in_(trending),
                    ),
                    literal(FOR_YOU_TREND_BOOST),
                ),
                else_=literal(0),
            )
            if trending
            else literal(0)
        )
        age_hours = func.extract("epoch", literal(now) - FeedPost.created_at) / 3600.0
        score = (
            literal(FOR_YOU_RECENCY_PER_HOUR) * age_hours
            + literal(FOR_YOU_LIKE_WEIGHT) * func.coalesce(likes.c.n, 0)
            + literal(FOR_YOU_REPLY_WEIGHT) * func.coalesce(replies.c.n, 0)
            + literal(FOR_YOU_SHARE_WEIGHT) * func.coalesce(shares.c.n, 0)
            + tracked
            + trend
        )
        return (
            self.db.query(FeedPost)
            .outerjoin(likes, likes.c.post_id == FeedPost.id)
            .outerjoin(replies, replies.c.post_id == FeedPost.id)
            .outerjoin(shares, shares.c.post_id == FeedPost.id)
            .filter(scoped)
            .order_by(desc(score), FeedPost.created_at.desc(), FeedPost.id.desc())
            .limit(limit)
            .all()
        )

    def insert_notification(
        self,
        *,
        recipient_id: UUID,
        actor_id: UUID,
        notif_type: str,
        target_type: str,
        target_id: UUID,
        post_id: Optional[UUID],
    ) -> bool:
        """Joins the caller's transaction. An identical unread ping already there makes this a no-op."""
        result = self.db.execute(
            pg_insert(FeedNotification)
            .values(
                recipient_id=recipient_id,
                actor_id=actor_id,
                notif_type=notif_type,
                target_type=target_type,
                target_id=target_id,
                post_id=post_id,
            )
            .on_conflict_do_nothing(
                index_elements=[
                    "recipient_id",
                    "actor_id",
                    "notif_type",
                    "target_type",
                    "target_id",
                ],
                index_where=text("NOT is_read"),
            )
        )
        return bool(result.rowcount)

    def notifications_for(self, recipient_id: UUID, limit: int) -> list[FeedNotification]:
        return (
            self.db.query(FeedNotification)
            .filter(FeedNotification.recipient_id == recipient_id)
            .order_by(FeedNotification.created_at.desc(), FeedNotification.id.desc())
            .limit(limit)
            .all()
        )

    def unread_notification_count(self, recipient_id: UUID) -> int:
        total = (
            self.db.query(func.count(FeedNotification.id))
            .filter(
                FeedNotification.recipient_id == recipient_id, FeedNotification.is_read.is_(False)
            )
            .scalar()
        )
        return int(total or 0)

    def mark_notification_read(self, recipient_id: UUID, notif_id: UUID) -> None:
        """Scoped to the recipient, so someone else's id is silently a no-op."""
        self.db.execute(
            update(FeedNotification)
            .where(FeedNotification.id == notif_id, FeedNotification.recipient_id == recipient_id)
            .values(is_read=True)
        )

    def mark_all_notifications_read(self, recipient_id: UUID) -> None:
        self.db.execute(
            update(FeedNotification)
            .where(
                FeedNotification.recipient_id == recipient_id, FeedNotification.is_read.is_(False)
            )
            .values(is_read=True)
        )

    def delete_notification(self, recipient_id: UUID, notif_id: UUID) -> None:
        self.db.query(FeedNotification).filter(
            FeedNotification.id == notif_id, FeedNotification.recipient_id == recipient_id
        ).delete(synchronize_session=False)

    def insert_report(
        self,
        *,
        reporter_id: UUID,
        target_type: str,
        post_id: UUID,
        comment_id: Optional[UUID],
        reason: str,
    ) -> bool:
        """Idempotent while the first report is still open."""
        result = self.db.execute(
            pg_insert(FeedReport)
            .values(
                reporter_id=reporter_id,
                target_type=target_type,
                post_id=post_id,
                comment_id=comment_id,
                reason=reason,
                status="pending",
            )
            .on_conflict_do_nothing()
        )
        return bool(result.rowcount)

    def open_report(
        self, reporter_id: UUID, post_id: UUID, comment_id: Optional[UUID]
    ) -> Optional[FeedReport]:
        query = self.db.query(FeedReport).filter(
            FeedReport.reporter_id == reporter_id,
            FeedReport.post_id == post_id,
            FeedReport.status == "pending",
        )
        if comment_id is None:
            query = query.filter(FeedReport.comment_id.is_(None))
        else:
            query = query.filter(FeedReport.comment_id == comment_id)
        return query.first()

    def get_report(self, report_id: UUID) -> Optional[FeedReport]:
        return self.db.query(FeedReport).filter(FeedReport.id == report_id).first()

    def list_reports(self, status: str, limit: int) -> list[FeedReport]:
        return (
            self.db.query(FeedReport)
            .filter(FeedReport.status == status)
            .order_by(FeedReport.created_at.asc(), FeedReport.id.asc())
            .limit(limit)
            .all()
        )

    def close_reports_for(
        self,
        *,
        post_id: UUID,
        comment_id: Optional[UUID],
        status: str,
        reviewer_id: UUID,
        now: datetime,
    ) -> None:
        """Every open report on the same item closes together."""
        query = update(FeedReport).where(
            FeedReport.post_id == post_id, FeedReport.status == "pending"
        )
        if comment_id is None:
            query = query.where(FeedReport.comment_id.is_(None))
        else:
            query = query.where(FeedReport.comment_id == comment_id)
        self.db.execute(query.values(status=status, reviewed_by=reviewer_id, reviewed_at=now))

    def posts_by_ids(self, post_ids: list[UUID]) -> dict[UUID, FeedPost]:
        if not post_ids:
            return {}
        return {
            row.id: row for row in self.db.query(FeedPost).filter(FeedPost.id.in_(post_ids)).all()
        }

    def comments_by_ids(self, comment_ids: list[UUID]) -> dict[UUID, FeedComment]:
        if not comment_ids:
            return {}
        rows = self.db.query(FeedComment).filter(FeedComment.id.in_(comment_ids)).all()
        return {row.id: row for row in rows}

    def soft_delete_post(self, post: FeedPost, actor_id: UUID, now: datetime) -> None:
        post.is_deleted = True
        post.deleted_at = now
        post.deleted_by = actor_id
        post.updated_at = now
        self.db.flush()
