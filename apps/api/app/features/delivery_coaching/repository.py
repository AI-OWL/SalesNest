"""Reads and writes for delivery coaching. Style rows are never queried for team views."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.delivery_coaching import CoachingMessageShown, RepStyleProfile, SkillEvent
from app.models.profiles import Profile
from app.models.session_transcripts import SessionTranscript
from app.models.training_sessions import TrainingSession


class DeliveryCoachingRepository:
    def __init__(self, db: Session):
        self.db = db

    def session(self, session_id: UUID) -> Optional[TrainingSession]:
        return self.db.query(TrainingSession).filter(TrainingSession.id == session_id).one_or_none()

    def profile(self, user_id: UUID) -> Optional[Profile]:
        return self.db.query(Profile).filter(Profile.id == user_id).one_or_none()

    def transcripts(self, session_id: UUID) -> List[SessionTranscript]:
        return (
            self.db.query(SessionTranscript)
            .filter(SessionTranscript.session_id == session_id)
            .order_by(SessionTranscript.timestamp.asc())
            .all()
        )

    def style_row(self, rep_id: UUID) -> Optional[RepStyleProfile]:
        return self.db.query(RepStyleProfile).filter(RepStyleProfile.rep_id == rep_id).one_or_none()

    def save_style(
        self,
        rep_id: UUID,
        *,
        baseline_wpm: Optional[float],
        baseline_pitch_range: Optional[float],
        baseline_energy_level: Optional[str],
        baseline_pause_tendency: Optional[float],
        sample_count: int,
        confidence_level: str,
        disputed_at_sample_count: Optional[int],
        recent_samples: list,
    ) -> RepStyleProfile:
        row = self.style_row(rep_id)
        if row is None:
            row = RepStyleProfile(rep_id=rep_id)
            self.db.add(row)
        row.baseline_wpm = baseline_wpm
        row.baseline_pitch_range = baseline_pitch_range
        row.baseline_energy_level = baseline_energy_level
        row.baseline_pause_tendency = baseline_pause_tendency
        row.sample_count = sample_count
        row.confidence_level = confidence_level
        row.disputed_at_sample_count = disputed_at_sample_count
        row.recent_samples = recent_samples
        row.last_updated = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(row)
        return row

    def replace_skill_events(
        self, rep_id: UUID, organization_id: UUID, session_id: UUID, events: List[dict]
    ) -> None:
        self.db.query(SkillEvent).filter(SkillEvent.session_id == session_id).delete(
            synchronize_session=False
        )
        for event in events:
            self.db.add(
                SkillEvent(
                    rep_id=rep_id,
                    organization_id=organization_id,
                    session_id=session_id,
                    event_type=event["event_type"],
                    severity_or_value=event["severity_or_value"],
                    timestamp_in_call=event.get("timestamp_in_call"),
                    deal_id=event.get("deal_id"),
                )
            )
        self.db.commit()

    def events_for_sessions(self, session_ids: List[UUID]) -> List[SkillEvent]:
        if not session_ids:
            return []
        return self.db.query(SkillEvent).filter(SkillEvent.session_id.in_(session_ids)).all()

    def message_for_session(self, session_id: UUID) -> Optional[CoachingMessageShown]:
        return (
            self.db.query(CoachingMessageShown)
            .filter(CoachingMessageShown.session_id == session_id)
            .order_by(CoachingMessageShown.shown_at.desc())
            .first()
        )

    def prior_open_message(self, rep_id: UUID, session_id: UUID) -> Optional[CoachingMessageShown]:
        return (
            self.db.query(CoachingMessageShown)
            .filter(
                CoachingMessageShown.rep_id == rep_id,
                CoachingMessageShown.session_id != session_id,
                CoachingMessageShown.followup_improved.is_(None),
            )
            .order_by(CoachingMessageShown.shown_at.desc())
            .first()
        )

    def save_message(
        self,
        *,
        rep_id: UUID,
        organization_id: UUID,
        session_id: UUID,
        template_id: str,
        style_tag_used: str,
        message_text: str,
        event_type: Optional[str],
    ) -> CoachingMessageShown:
        row = self.message_for_session(session_id)
        if row is None:
            row = CoachingMessageShown(
                rep_id=rep_id,
                organization_id=organization_id,
                session_id=session_id,
                message_template_id=template_id,
                style_tag_used=style_tag_used,
                message_text=message_text,
                event_type=event_type,
            )
            self.db.add(row)
        else:
            row.message_template_id = template_id
            row.style_tag_used = style_tag_used
            row.message_text = message_text
            row.event_type = event_type
        self.db.commit()
        self.db.refresh(row)
        return row

    def set_followup(self, row: CoachingMessageShown, improved: bool) -> None:
        row.followup_improved = improved
        self.db.commit()

    def set_helpful(self, session_id: UUID, helpful: bool) -> Optional[CoachingMessageShown]:
        row = self.message_for_session(session_id)
        if row is None:
            return None
        row.rep_marked_helpful = helpful
        self.db.commit()
        self.db.refresh(row)
        return row

    def recent_completed_ids(self, user_id: UUID, limit: int) -> List[UUID]:
        rows = (
            self.db.query(TrainingSession.id)
            .filter(TrainingSession.user_id == user_id, TrainingSession.status == "completed")
            .order_by(
                TrainingSession.completed_at.desc().nullslast(), TrainingSession.created_at.desc()
            )
            .limit(limit)
            .all()
        )
        return [row[0] for row in rows]

    def org_reps(self, organization_id: UUID) -> List[Profile]:
        return self.db.query(Profile).filter(Profile.organization_id == organization_id).all()

    def recent_org_session_ids(self, organization_id: UUID, limit: int) -> List[UUID]:
        rows = (
            self.db.query(TrainingSession.id)
            .join(Profile, Profile.id == TrainingSession.user_id)
            .filter(
                Profile.organization_id == organization_id, TrainingSession.status == "completed"
            )
            .order_by(
                TrainingSession.completed_at.desc().nullslast(), TrainingSession.created_at.desc()
            )
            .limit(limit)
            .all()
        )
        return [row[0] for row in rows]
