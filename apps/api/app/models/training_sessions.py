"""
Training Session Model - Maps to training_sessions table
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, desc, text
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
    frustration_summary_json = Column(JSONB, nullable=True)
    # Open House Practice. Null on every other practice mode. History rows stay when a listing goes stale.
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="SET NULL"), nullable=True
    )
    brief_version_used = Column(Integer, nullable=True)
    open_house_scenario_id = Column(
        UUID(as_uuid=True),
        ForeignKey("open_house_scenarios.id", ondelete="SET NULL"),
        nullable=True,
    )
    open_house_mode = Column(String, nullable=True)  # live_open_house | historical_practice
    open_house_scores = Column(JSONB, nullable=True)
    open_house_weakest_dimension = Column(String, nullable=True)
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
    report_card = relationship(
        "SessionReportCard",
        back_populates="session",
        uselist=False,
        cascade="all, delete-orphan",
    )
    ai_analyses = relationship("AIAnalysis", back_populates="session", cascade="all, delete-orphan")
    manager_feedbacks = relationship(
        "ManagerFeedback", back_populates="session", cascade="all, delete-orphan"
    )

    __table_args__ = (
        # Per-user lists: started_at (list API) and created_at (export) — DESC matches ORDER BY ... DESC.
        Index(
            "ix_training_sessions_user_id_started_at",
            user_id,
            desc(started_at),
        ),
        Index(
            "ix_training_sessions_user_id_created_at",
            user_id,
            desc(created_at),
        ),
        Index("ix_training_sessions_listing_id", "listing_id"),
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
