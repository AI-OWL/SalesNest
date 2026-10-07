"""Persistence for Open House Practice. Scoring never reads real visitor notes."""

from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.open_house import (
    Listing,
    ListingBrief,
    ListingFact,
    ListingStatusEvent,
    OpenHouseNextStep,
    OpenHouseScenario,
    RealVisitorNote,
)
from app.models.profiles import Profile
from app.models.session_transcripts import SessionTranscript
from app.models.training_sessions import TrainingSession


def _now() -> datetime:
    return datetime.now(timezone.utc)


class OpenHouseRepository:
    def __init__(self, db: Session):
        self.db = db

    def commit(self) -> None:
        self.db.commit()

    def listing(self, listing_id: UUID, org_id: UUID) -> Listing | None:
        return (
            self.db.query(Listing)
            .filter(Listing.id == listing_id, Listing.org_id == org_id)
            .one_or_none()
        )

    def list_listings(self, org_id: UUID) -> list[Listing]:
        return (
            self.db.query(Listing)
            .filter(Listing.org_id == org_id)
            .order_by(Listing.created_at.desc())
            .all()
        )

    def add(self, row) -> None:
        self.db.add(row)
        self.db.flush()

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

    def latest_brief(self, listing_id: UUID) -> ListingBrief | None:
        return (
            self.db.query(ListingBrief)
            .filter(ListingBrief.listing_id == listing_id)
            .order_by(ListingBrief.version.desc())
            .first()
        )

    def briefs(self, listing_id: UUID) -> list[ListingBrief]:
        return (
            self.db.query(ListingBrief)
            .filter(ListingBrief.listing_id == listing_id)
            .order_by(ListingBrief.version.desc())
            .all()
        )

    def mark_briefs_stale(self, listing_id: UUID) -> int:
        """Flip fresh briefs to stale. Practice sessions are not touched or deleted."""
        rows = (
            self.db.query(ListingBrief)
            .filter(ListingBrief.listing_id == listing_id, ListingBrief.status == "fresh")
            .all()
        )
        for row in rows:
            row.status = "stale"
        return len(rows)

    def scenarios(self, listing_id: UUID, archetype: str | None) -> list[OpenHouseScenario]:
        query = self.db.query(OpenHouseScenario).filter(OpenHouseScenario.listing_id == listing_id)
        if archetype:
            query = query.filter(OpenHouseScenario.archetype == archetype)
        return query.order_by(OpenHouseScenario.generated_at.desc()).all()

    def scenario(self, scenario_id: UUID) -> OpenHouseScenario | None:
        return (
            self.db.query(OpenHouseScenario)
            .filter(OpenHouseScenario.id == scenario_id)
            .one_or_none()
        )

    def session(self, session_id: UUID) -> TrainingSession | None:
        return self.db.query(TrainingSession).filter(TrainingSession.id == session_id).one_or_none()

    def sessions_for_listing(self, listing_id: UUID, user_id: UUID) -> list[TrainingSession]:
        return (
            self.db.query(TrainingSession)
            .filter(TrainingSession.listing_id == listing_id, TrainingSession.user_id == user_id)
            .order_by(TrainingSession.started_at.desc())
            .all()
        )

    def transcripts(self, session_id: UUID) -> list[SessionTranscript]:
        return (
            self.db.query(SessionTranscript)
            .filter(SessionTranscript.session_id == session_id)
            .order_by(SessionTranscript.timestamp.asc())
            .all()
        )

    def record_status(
        self,
        listing: Listing,
        *,
        previous: str | None,
        eligible: bool,
        reason: str,
        actor_id: UUID | None,
    ) -> None:
        self.db.add(
            ListingStatusEvent(
                listing_id=listing.id,
                previous_status=previous,
                new_status=listing.status,
                verification_source=listing.verification_source,
                eligible=eligible,
                reason=reason,
                actor_id=actor_id,
            )
        )

    def profile(self, user_id: UUID) -> Profile | None:
        return self.db.query(Profile).filter(Profile.id == user_id).one_or_none()

    def org_profiles(self, org_id: UUID) -> list[Profile]:
        return self.db.query(Profile).filter(Profile.organization_id == org_id).all()

    def upcoming_listings(self, now: datetime) -> list[Listing]:
        return (
            self.db.query(Listing)
            .filter(
                Listing.upcoming_open_house_at.isnot(None), Listing.upcoming_open_house_at >= now
            )
            .all()
        )

    def visitor_notes(self, listing_id: UUID) -> list[RealVisitorNote]:
        return (
            self.db.query(RealVisitorNote)
            .filter(RealVisitorNote.listing_id == listing_id)
            .order_by(RealVisitorNote.created_at.desc())
            .all()
        )

    def visitor_note(self, note_id: UUID) -> RealVisitorNote | None:
        return self.db.query(RealVisitorNote).filter(RealVisitorNote.id == note_id).one_or_none()

    def add_next_step(self, note: RealVisitorNote, action: str) -> OpenHouseNextStep:
        row = OpenHouseNextStep(
            note_id=note.id,
            listing_id=note.listing_id,
            agent_id=note.agent_id,
            action=action,
            consent_detail=note.consent_detail.strip(),
            created_at=_now(),
        )
        self.db.add(row)
        self.db.flush()
        return row
