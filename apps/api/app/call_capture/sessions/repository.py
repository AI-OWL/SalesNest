"""Unified session persistence with state guards."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from app.database import get_db_session
from app.models.call_capture import UnifiedSession

from .state_machine import (
    LIVE,
    PENDING_REP_REVIEW,
    PROCESSING,
    RELEASED_TO_ADMIN,
    assert_transition,
)

logger = logging.getLogger(__name__)


class UnifiedSessionRepository:
    @staticmethod
    def _detach(db, row: Optional[UnifiedSession]) -> Optional[UnifiedSession]:
        """Flush pending writes and detach so callers can use the row after the session closes."""
        if row is None:
            return None
        db.flush()
        db.expunge(row)
        return row

    @staticmethod
    def _detach_all(db, rows: List[UnifiedSession]) -> List[UnifiedSession]:
        db.flush()
        for row in rows:
            db.expunge(row)
        return rows

    def get(self, session_id: UUID) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            return self._detach(db, row)

    def list_for_rep(
        self,
        *,
        sales_rep_id: UUID,
        states: Optional[List[str]] = None,
        limit: int = 30,
    ) -> List[UnifiedSession]:
        with get_db_session() as db:
            q = db.query(UnifiedSession).filter(UnifiedSession.sales_rep_id == sales_rep_id)
            if states:
                q = q.filter(UnifiedSession.state.in_(states))
            return self._detach_all(
                db,
                q.order_by(
                    UnifiedSession.started_at.desc().nullslast(),
                    UnifiedSession.created_at.desc(),
                )
                .limit(limit)
                .all(),
            )

    def list_for_org_admin(
        self,
        *,
        organization_id: UUID,
        limit: int = 50,
    ) -> List[UnifiedSession]:
        return self.list_for_org(
            organization_id=organization_id,
            states=[RELEASED_TO_ADMIN],
            limit=limit,
        )

    def list_for_org(
        self,
        *,
        organization_id: UUID,
        states: Optional[List[str]] = None,
        limit: int = 50,
    ) -> List[UnifiedSession]:
        with get_db_session() as db:
            q = db.query(UnifiedSession).filter(UnifiedSession.organization_id == organization_id)
            if states:
                q = q.filter(UnifiedSession.state.in_(states))
            return self._detach_all(
                db,
                q.order_by(
                    UnifiedSession.started_at.desc().nullslast(),
                    UnifiedSession.created_at.desc(),
                )
                .limit(limit)
                .all(),
            )

    def find_by_calendar_event(
        self,
        *,
        sales_rep_id: UUID,
        external_meeting_id: str,
    ) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = (
                db.query(UnifiedSession)
                .filter(
                    UnifiedSession.sales_rep_id == sales_rep_id,
                    UnifiedSession.external_meeting_id == external_meeting_id,
                    UnifiedSession.state.in_([LIVE, PROCESSING]),
                )
                .order_by(UnifiedSession.created_at.desc())
                .first()
            )
            return self._detach(db, row)

    def create_live_session(
        self,
        *,
        organization_id: UUID,
        sales_rep_id: UUID,
        channel: str,
        provider: Optional[str] = None,
        client_name: Optional[str] = None,
        meeting_url: Optional[str] = None,
        external_meeting_id: Optional[str] = None,
        gateway_session_key: Optional[str] = None,
        started_at: Optional[datetime] = None,
    ) -> UnifiedSession:
        with get_db_session() as db:
            row = UnifiedSession(
                organization_id=organization_id,
                sales_rep_id=sales_rep_id,
                channel=channel,
                provider=provider,
                client_name=client_name,
                meeting_url=meeting_url,
                external_meeting_id=external_meeting_id,
                state=LIVE,
                started_at=started_at or datetime.now(timezone.utc),
            )
            db.add(row)
            db.flush()
            row.gateway_session_key = gateway_session_key or str(row.id)
            db.flush()
            return self._detach(db, row)

    def reset_for_recall_retry(self, session_id: UUID) -> bool:
        """Move session back to PROCESSING so transcript can be re-imported from Recall."""
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row:
                return False
            if row.state not in (LIVE, PENDING_REP_REVIEW):
                return row.state == PROCESSING
            row.state = PROCESSING
            row.raw_transcript = []
            row.corrected_transcript = []
            row.transcript_corrections = []
            row.ai_analysis = None
            row.tactical_corrections = []
            row.processing_error = None
            row.updated_at = datetime.now(timezone.utc)
            return True

    def append_transcript_chunks(
        self,
        session_id: UUID,
        chunks: List[Dict[str, Any]],
    ) -> bool:
        if not chunks:
            return True
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row or row.state not in (LIVE, PROCESSING):
                return False
            existing = list(row.raw_transcript or [])
            existing.extend(chunks)
            row.raw_transcript = existing
            row.updated_at = datetime.now(timezone.utc)
            return True

    def mark_processing(
        self, session_id: UUID, *, ended_at: Optional[datetime] = None
    ) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row:
                return None
            if row.state == LIVE:
                assert_transition(row.state, PROCESSING)
                row.state = PROCESSING
            elif row.state != PROCESSING:
                assert_transition(row.state, PROCESSING)
                row.state = PROCESSING
            if ended_at and row.started_at and ended_at < row.started_at:
                ended_at = None
            row.ended_at = ended_at or row.ended_at or datetime.now(timezone.utc)
            row.updated_at = datetime.now(timezone.utc)
            return self._detach(db, row)

    def complete_processing(
        self,
        session_id: UUID,
        *,
        corrected_transcript: List[dict],
        transcript_corrections: List[dict],
        ai_analysis: dict,
        tactical_corrections: List[dict],
    ) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row:
                return None
            if row.state == RELEASED_TO_ADMIN:
                return self._detach(db, row)
            if row.state == PENDING_REP_REVIEW:
                row.corrected_transcript = corrected_transcript
                row.transcript_corrections = transcript_corrections
                row.ai_analysis = ai_analysis
                row.tactical_corrections = tactical_corrections
                row.processing_error = None
                row.updated_at = datetime.now(timezone.utc)
                return self._detach(db, row)
            if row.state == LIVE:
                row.state = PROCESSING
            elif row.state != PROCESSING:
                assert_transition(row.state, PROCESSING)
                row.state = PROCESSING
            row.ended_at = row.ended_at or datetime.now(timezone.utc)
            assert_transition(row.state, PENDING_REP_REVIEW)
            row.corrected_transcript = corrected_transcript
            row.transcript_corrections = transcript_corrections
            row.ai_analysis = ai_analysis
            row.tactical_corrections = tactical_corrections
            row.state = PENDING_REP_REVIEW
            row.processing_error = None
            row.updated_at = datetime.now(timezone.utc)
            return self._detach(db, row)

    def mark_processing_failed(self, session_id: UUID, error: str) -> None:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row:
                return
            row.processing_error = error[:2000]
            row.updated_at = datetime.now(timezone.utc)

    def release_to_admin(
        self,
        session_id: UUID,
        *,
        sales_rep_id: UUID,
        rep_feedback: Optional[str],
    ) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row or row.sales_rep_id != sales_rep_id:
                return None
            assert_transition(row.state, RELEASED_TO_ADMIN)
            row.state = RELEASED_TO_ADMIN
            row.rep_feedback = rep_feedback
            row.released_by = sales_rep_id
            row.released_at = datetime.now(timezone.utc)
            row.updated_at = datetime.now(timezone.utc)
            return self._detach(db, row)

    def set_recall_bot_id(self, session_id: UUID, bot_id: str) -> None:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if row:
                row.recall_bot_id = bot_id
                row.updated_at = datetime.now(timezone.utc)

    def mark_rep_viewed(self, session_id: UUID, *, sales_rep_id: UUID) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row or row.sales_rep_id != sales_rep_id:
                return None
            if row.rep_viewed_at is None:
                row.rep_viewed_at = datetime.now(timezone.utc)
                row.updated_at = datetime.now(timezone.utc)
            return self._detach(db, row)

    def update_manager_review(
        self,
        session_id: UUID,
        *,
        organization_id: UUID,
        flagged_for_1on1: Optional[bool] = None,
        manager_score: Optional[int] = None,
        manager_coaching_notes: Optional[str] = None,
        clear_manager_score: bool = False,
    ) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row or row.organization_id != organization_id:
                return None
            if flagged_for_1on1 is not None:
                row.flagged_for_1on1 = flagged_for_1on1
            if clear_manager_score:
                row.manager_score = None
            elif manager_score is not None:
                row.manager_score = max(0, min(100, int(manager_score)))
            if manager_coaching_notes is not None:
                row.manager_coaching_notes = manager_coaching_notes
            row.updated_at = datetime.now(timezone.utc)
            return self._detach(db, row)

    def list_for_org_since(
        self,
        *,
        organization_id: UUID,
        since: datetime,
        limit: int = 500,
    ) -> List[UnifiedSession]:
        with get_db_session() as db:
            q = (
                db.query(UnifiedSession)
                .filter(
                    UnifiedSession.organization_id == organization_id,
                    UnifiedSession.started_at >= since,
                    UnifiedSession.ai_analysis.isnot(None),
                )
                .order_by(
                    UnifiedSession.started_at.desc().nullslast(),
                    UnifiedSession.created_at.desc(),
                )
                .limit(limit)
            )
            return self._detach_all(db, q.all())
