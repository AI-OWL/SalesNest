"""
Training Session Model - Maps to training_sessions table
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class TrainingSession(Base):
    __tablename__ = "training_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    persona_id = Column(UUID(as_uuid=True), ForeignKey("personas.id"), nullable=True)
    lead_id = Column(UUID(as_uuid=True), ForeignKey("leads.id", ondelete="SET NULL"), nullable=True)
    session_type = Column(String, nullable=False, default="voice")  # voice, text
    status = Column(
        String, nullable=False, default="in_progress"
    )  # in_progress, completed, abandoned
    started_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    duration_seconds = Column(Integer, nullable=True)
    session_metadata = Column("metadata", JSONB, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    user = relationship("Profile", back_populates="training_sessions")
    persona = relationship("Persona", back_populates="training_sessions")
    lead = relationship("Lead", back_populates="training_sessions")
    transcripts = relationship(
        "SessionTranscript", back_populates="session", cascade="all, delete-orphan"
    )
    scores = relationship(
        "SessionScore",
        back_populates="session",
        uselist=False,
        cascade="all, delete-orphan",
    )
    ai_analyses = relationship("AIAnalysis", back_populates="session", cascade="all, delete-orphan")
    manager_feedbacks = relationship(
        "ManagerFeedback", back_populates="session", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index(
            "ix_training_sessions_daily_challenge_completed_utc_day",
            text("((metadata->>'daily_challenge_date'))"),
            text("(date(timezone('UTC', completed_at)))"),
            postgresql_where=text(
                "status = 'completed' AND completed_at IS NOT NULL "
                "AND (metadata->>'daily_challenge_date') IS NOT NULL"
            ),
        ),
    )
