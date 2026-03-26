"""ORM model for emotion_profiles table (per-lead upsert)."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class EmotionProfileRecord(Base):
    __tablename__ = "emotion_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(
        UUID(as_uuid=True),
        ForeignKey("leads.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    valence = Column(Float, nullable=True)
    arousal = Column(Float, nullable=True)
    dominance = Column(Float, nullable=True)
    joy = Column(Float, nullable=True)
    sadness = Column(Float, nullable=True)
    anger = Column(Float, nullable=True)
    fear = Column(Float, nullable=True)
    surprise = Column(Float, nullable=True)
    disgust = Column(Float, nullable=True)
    neutral = Column(Float, nullable=True)
    sentiment_positive = Column(Float, nullable=True)
    sentiment_negative = Column(Float, nullable=True)
    sentiment_neutral = Column(Float, nullable=True)
    dominant_emotion = Column(String(64), nullable=True)
    emotion_trajectory = Column(JSONB, nullable=True)
    computed_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
