"""
Hatch Learning Call Integration - Bridge to voice training sessions
"""

import logging
from typing import Optional
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.models.training_sessions import TrainingSession

logger = logging.getLogger(__name__)


class HatchCallIntegration:
    """Bridge between Hatch learning calls and the voice training system."""

    def create_training_session(
        self,
        user_id: str,
        persona_id: Optional[UUID] = None,
    ) -> Optional[TrainingSession]:
        """Create a TrainingSession for a Hatch call."""
        with get_db_session() as db:
            session = TrainingSession(
                user_id=user_id,
                persona_id=persona_id,
                session_type="voice",
                status="pending",
            )
            db.add(session)
            db.flush()
            return session

    def get_ws_url(self) -> str:
        """Get WebSocket URL for voice training."""
        return getattr(settings, "WS_URL", "ws://localhost:8000")

    def complete_training_session(
        self,
        session_id: UUID,
        score: Optional[float] = None,
        duration_seconds: Optional[int] = None,
    ) -> None:
        """Mark a training session as completed."""
        with get_db_session() as db:
            session = (
                db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
            )
            if session:
                session.status = "completed"
                if duration_seconds:
                    session.duration_seconds = duration_seconds
                db.flush()
