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
    def get(self, session_id: UUID) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            return db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()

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
            return (
                q.order_by(UnifiedSession.created_at.desc())
                .limit(limit)
                .all()
            )

    def list_for_org_admin(
        self,
        *,
        organization_id: UUID,
        limit: int = 50,
    ) -> List[UnifiedSession]:
        with get_db_session() as db:
            return (
                db.query(UnifiedSession)
                .filter(
                    UnifiedSession.organization_id == organization_id,
                    UnifiedSession.state == RELEASED_TO_ADMIN,
                )
                .order_by(UnifiedSession.released_at.desc().nullslast())
                .limit(limit)
                .all()
            )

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
                started_at=datetime.now(timezone.utc),
            )
            db.add(row)
            db.flush()
            row.gateway_session_key = gateway_session_key or str(row.id)
            db.flush()
            db.refresh(row)
            return row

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

    def mark_processing(self, session_id: UUID) -> Optional[UnifiedSession]:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if not row:
                return None
            assert_transition(row.state, PROCESSING)
            row.state = PROCESSING
            row.ended_at = row.ended_at or datetime.now(timezone.utc)
            row.updated_at = datetime.now(timezone.utc)
            db.flush()
            db.refresh(row)
            return row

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
            assert_transition(row.state, PENDING_REP_REVIEW)
            row.corrected_transcript = corrected_transcript
            row.transcript_corrections = transcript_corrections
            row.ai_analysis = ai_analysis
            row.tactical_corrections = tactical_corrections
            row.state = PENDING_REP_REVIEW
            row.processing_error = None
            row.updated_at = datetime.now(timezone.utc)
            db.flush()
            db.refresh(row)
            return row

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
            db.flush()
            db.refresh(row)
            return row

    def set_recall_bot_id(self, session_id: UUID, bot_id: str) -> None:
        with get_db_session() as db:
            row = db.query(UnifiedSession).filter(UnifiedSession.id == session_id).first()
            if row:
                row.recall_bot_id = bot_id
                row.updated_at = datetime.now(timezone.utc)
