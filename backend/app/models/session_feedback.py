"""User-submitted feedback after a training session."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class SessionFeedback(Base):
    __tablename__ = "session_feedback"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True), ForeignKey("training_sessions.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    submitted_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    overall_rating = Column(Integer, nullable=True)
    ai_realisticness = Column(String(64), nullable=True)
    difficulty_felt = Column(String(32), nullable=True)
    improvement_suggestion = Column(Text, nullable=True)
    would_recommend = Column(Boolean, nullable=True)
    voice_quality_rating = Column(Integer, nullable=True)
    skills_practiced = Column(JSONB, nullable=True)
    session_mood = Column(String(32), nullable=True)
