"""Persistence for the desk shell. Listing, fact, brief, and score rows belong to Open House."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from sqlalchemy import Text, func, or_, select, text
from sqlalchemy.orm import Session

from app.features.team.org_rep_roster import org_team_roster_clause
from app.models.open_house import Listing, ListingFact
from app.models.practice_desk import (
    PracticeDeskAssignment,
    PracticeDeskAssignmentCompletion,
    PracticeDeskFile,
    PracticeDeskFolder,
    PracticeDeskMessage,
    PracticeDeskSession,
    PracticeDeskShare,
    RepGroup,
    RepGroupMember,
)
from app.models.profiles import Profile
from app.models.training_sessions import TrainingSession


class PracticeDeskRepository:
    def __init__(self, db: Session):
        self.db = db

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()

    def add(self, row) -> None:
        self.db.add(row)
        self.db.flush()

    # Sessions -----------------------------------------------------------------

    def session(self, session_id: UUID) -> PracticeDeskSession | None:
        return (
            self.db.query(PracticeDeskSession)
            .filter(PracticeDeskSession.id == session_id)
            .one_or_none()
        )

    def owned_sessions(
        self,
        owner_id: UUID,
        *,
        folder_id: UUID | None,
        search: str | None,
        archived: bool,
    ) -> list[PracticeDeskSession]:
        query = self.db.query(PracticeDeskSession).filter(PracticeDeskSession.owner_id == owner_id)
        if archived:
            query = query.filter(PracticeDeskSession.archived_at.isnot(None))
        else:
            query = query.filter(PracticeDeskSession.archived_at.is_(None))
        if folder_id is not None:
            query = query.filter(PracticeDeskSession.folder_id == folder_id)
        needle = (search or "").strip()
        if needle:
            pattern = f"%{needle}%"
            matching_messages = select(PracticeDeskMessage.session_id).where(
                PracticeDeskMessage.content.cast(Text).ilike(pattern)
            )
            query = query.filter(
                or_(
                    PracticeDeskSession.title.ilike(pattern),
                    PracticeDeskSession.id.in_(matching_messages),
                )
            )
        return query.order_by(PracticeDeskSession.updated_at.desc()).limit(200).all()

    def shared_with(self, user_id: UUID, org_id: UUID) -> list[PracticeDeskSession]:
        return (
            self.db.query(PracticeDeskSession)
            .join(PracticeDeskShare, PracticeDeskShare.session_id == PracticeDeskSession.id)
            .filter(
                PracticeDeskShare.org_id == org_id,
                PracticeDeskSession.org_id == org_id,
                PracticeDeskSession.owner_id != user_id,
                PracticeDeskSession.archived_at.is_(None),
                or_(
                    PracticeDeskShare.shared_with == user_id,
                    PracticeDeskShare.shared_with.is_(None),
                ),
            )
            .order_by(PracticeDeskSession.updated_at.desc())
            .distinct()
            .limit(100)
            .all()
        )

    def is_shared_with(self, session_id: UUID, user_id: UUID, org_id: UUID) -> bool:
        return (
            self.db.query(PracticeDeskShare.id)
            .filter(
                PracticeDeskShare.session_id == session_id,
                PracticeDeskShare.org_id == org_id,
                or_(
                    PracticeDeskShare.shared_with == user_id,
                    PracticeDeskShare.shared_with.is_(None),
                ),
            )
            .first()
            is not None
        )

    def sessions_for_listing(self, listing_id: UUID) -> list[PracticeDeskSession]:
        return (
            self.db.query(PracticeDeskSession)
            .filter(PracticeDeskSession.linked_domain_entity_id == listing_id)
            .all()
        )

    def owner_session_for_listing(
        self, owner_id: UUID, listing_id: UUID
    ) -> PracticeDeskSession | None:
        return (
            self.db.query(PracticeDeskSession)
            .filter(
                PracticeDeskSession.owner_id == owner_id,
                PracticeDeskSession.linked_domain_entity_id == listing_id,
            )
            .order_by(
                PracticeDeskSession.archived_at.isnot(None), PracticeDeskSession.updated_at.desc()
            )
            .first()
        )

    def messages(self, session_id: UUID) -> list[PracticeDeskMessage]:
        return (
            self.db.query(PracticeDeskMessage)
            .filter(PracticeDeskMessage.session_id == session_id)
            .order_by(PracticeDeskMessage.created_at.asc())
            .all()
        )

    def add_message(
        self, session_id: UUID, role: str, stage: str, content: dict
    ) -> PracticeDeskMessage:
        row = PracticeDeskMessage(session_id=session_id, role=role, stage=stage, content=content)
        self.add(row)
        return row

    # Folders ------------------------------------------------------------------

    def folders(self, owner_id: UUID) -> list[PracticeDeskFolder]:
        return (
            self.db.query(PracticeDeskFolder)
            .filter(PracticeDeskFolder.owner_id == owner_id)
            .order_by(PracticeDeskFolder.created_at.desc())
            .all()
        )

    def folder(self, folder_id: UUID) -> PracticeDeskFolder | None:
        return (
            self.db.query(PracticeDeskFolder)
            .filter(PracticeDeskFolder.id == folder_id)
            .one_or_none()
        )

    def delete_folder(self, folder: PracticeDeskFolder) -> None:
        self.db.query(PracticeDeskSession).filter(
            PracticeDeskSession.folder_id == folder.id
        ).update({PracticeDeskSession.folder_id: None}, synchronize_session=False)
        self.db.delete(folder)

    # Files and shares ---------------------------------------------------------

    def file(self, file_id: UUID) -> PracticeDeskFile | None:
        return self.db.query(PracticeDeskFile).filter(PracticeDeskFile.id == file_id).one_or_none()

    def share_exists(self, session_id: UUID, shared_with: UUID | None) -> bool:
        query = self.db.query(PracticeDeskShare.id).filter(
            PracticeDeskShare.session_id == session_id
        )
        if shared_with is None:
            query = query.filter(PracticeDeskShare.shared_with.is_(None))
        else:
            query = query.filter(PracticeDeskShare.shared_with == shared_with)
        return query.first() is not None

    # Listings (match only; status is written by Open House) -------------------

    def listing(self, listing_id: UUID) -> Listing | None:
        return self.db.query(Listing).filter(Listing.id == listing_id).one_or_none()

    def lock_listing_key(self, org_id: UUID, key: str) -> None:
        """Serialize create-or-match for one address so two reps cannot race a duplicate row."""
        self.db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": f"listing:{org_id}:{key}"}
        )

    def match_listing(
        self, org_id: UUID, *, mls_id: str | None, address_key: str | None
    ) -> Listing | None:
        if mls_id:
            found = (
                self.db.query(Listing)
                .filter(Listing.org_id == org_id, func.lower(Listing.mls_id) == mls_id.lower())
                .order_by(Listing.created_at.asc())
                .first()
            )
            if found is not None:
                return found
        if address_key:
            return (
                self.db.query(Listing)
                .filter(Listing.org_id == org_id, Listing.address_key == address_key)
                .order_by(Listing.created_at.asc())
                .first()
            )
        return None

    def facts(self, listing_id: UUID) -> list[ListingFact]:
        return (
            self.db.query(ListingFact)
            .filter(ListingFact.listing_id == listing_id)
            .order_by(ListingFact.created_at.asc())
            .all()
        )

    def fact_by_key(self, listing_id: UUID, field_key: str) -> ListingFact | None:
        return (
            self.db.query(ListingFact)
            .filter(ListingFact.listing_id == listing_id, ListingFact.field_key == field_key)
            .one_or_none()
        )

    # Practice history ---------------------------------------------------------

    def training_session(self, session_id: UUID) -> TrainingSession | None:
        return self.db.query(TrainingSession).filter(TrainingSession.id == session_id).one_or_none()

    def training_sessions(self, listing_id: UUID, user_id: UUID) -> list[TrainingSession]:
        return (
            self.db.query(TrainingSession)
            .filter(TrainingSession.listing_id == listing_id, TrainingSession.user_id == user_id)
            .order_by(TrainingSession.started_at.desc())
            .limit(100)
            .all()
        )

    # People and groups --------------------------------------------------------

    def profile(self, user_id: UUID) -> Profile | None:
        return self.db.query(Profile).filter(Profile.id == user_id).one_or_none()

    def profiles(self, ids: list[UUID]) -> dict[UUID, Profile]:
        if not ids:
            return {}
        rows = self.db.query(Profile).filter(Profile.id.in_(ids)).all()
        return {row.id: row for row in rows}

    def roster(self, org_id: UUID) -> list[Profile]:
        return (
            self.db.query(Profile)
            .filter(org_team_roster_clause(org_id))
            .order_by(Profile.full_name.asc())
            .limit(500)
            .all()
        )

    def groups(self, org_id: UUID) -> list[RepGroup]:
        return (
            self.db.query(RepGroup)
            .filter(RepGroup.org_id == org_id)
            .order_by(RepGroup.name.asc())
            .all()
        )

    def group(self, group_id: UUID) -> RepGroup | None:
        return self.db.query(RepGroup).filter(RepGroup.id == group_id).one_or_none()

    def group_member_ids(self, group_id: UUID) -> list[UUID]:
        rows = (
            self.db.query(RepGroupMember.profile_id)
            .filter(RepGroupMember.group_id == group_id)
            .all()
        )
        return [row[0] for row in rows]

    def replace_group_members(self, group_id: UUID, member_ids: list[UUID]) -> None:
        self.db.query(RepGroupMember).filter(RepGroupMember.group_id == group_id).delete(
            synchronize_session=False
        )
        for member_id in dict.fromkeys(member_ids):
            self.db.add(RepGroupMember(group_id=group_id, profile_id=member_id))
        self.db.flush()

    # Assignments --------------------------------------------------------------

    def assignment(self, assignment_id: UUID) -> PracticeDeskAssignment | None:
        return (
            self.db.query(PracticeDeskAssignment)
            .filter(PracticeDeskAssignment.id == assignment_id)
            .one_or_none()
        )

    def assignments_for_org(self, org_id: UUID) -> list[PracticeDeskAssignment]:
        return (
            self.db.query(PracticeDeskAssignment)
            .filter(PracticeDeskAssignment.org_id == org_id)
            .order_by(PracticeDeskAssignment.created_at.desc())
            .limit(200)
            .all()
        )

    def assignments_for_session(self, session_id: UUID) -> list[PracticeDeskAssignment]:
        return (
            self.db.query(PracticeDeskAssignment)
            .filter(PracticeDeskAssignment.session_id == session_id)
            .order_by(PracticeDeskAssignment.created_at.desc())
            .all()
        )

    def completions(self, assignment_id: UUID) -> list[PracticeDeskAssignmentCompletion]:
        return (
            self.db.query(PracticeDeskAssignmentCompletion)
            .filter(PracticeDeskAssignmentCompletion.assignment_id == assignment_id)
            .all()
        )

    def completion(
        self, assignment_id: UUID, rep_id: UUID
    ) -> PracticeDeskAssignmentCompletion | None:
        return (
            self.db.query(PracticeDeskAssignmentCompletion)
            .filter(
                PracticeDeskAssignmentCompletion.assignment_id == assignment_id,
                PracticeDeskAssignmentCompletion.rep_id == rep_id,
            )
            .one_or_none()
        )

    def completions_for_rep(self, rep_id: UUID) -> list[PracticeDeskAssignmentCompletion]:
        return (
            self.db.query(PracticeDeskAssignmentCompletion)
            .filter(PracticeDeskAssignmentCompletion.rep_id == rep_id)
            .order_by(PracticeDeskAssignmentCompletion.updated_at.desc())
            .limit(100)
            .all()
        )

    def open_completions(
        self, rep_id: UUID, listing_id: UUID, started_at: datetime | None
    ) -> list[tuple[PracticeDeskAssignmentCompletion, PracticeDeskAssignment]]:
        query = (
            self.db.query(PracticeDeskAssignmentCompletion, PracticeDeskAssignment)
            .join(
                PracticeDeskAssignment,
                PracticeDeskAssignment.id == PracticeDeskAssignmentCompletion.assignment_id,
            )
            .filter(
                PracticeDeskAssignmentCompletion.rep_id == rep_id,
                PracticeDeskAssignment.listing_id == listing_id,
            )
        )
        if started_at is not None:
            query = query.filter(PracticeDeskAssignment.created_at <= started_at)
        return query.all()

    def overdue_assignments(
        self, now: datetime, org_id: UUID | None
    ) -> list[PracticeDeskAssignment]:
        query = self.db.query(PracticeDeskAssignment).filter(
            PracticeDeskAssignment.due_at.isnot(None),
            PracticeDeskAssignment.due_at < now,
            PracticeDeskAssignment.overdue_notified_at.is_(None),
        )
        if org_id is not None:
            query = query.filter(PracticeDeskAssignment.org_id == org_id)
        return query.all()
