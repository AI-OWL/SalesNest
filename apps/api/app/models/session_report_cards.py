"""Persisted AI-generated report card for a completed training session."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class SessionReportCard(Base):
    __tablename__ = "session_report_cards"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("training_sessions.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    generated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    scenario_title = Column(String(512), nullable=False, default="")
    persona_name = Column(String(512), nullable=False, default="")
    difficulty = Column(String(64), nullable=False, default="medium")
    duration_seconds = Column(Integer, nullable=False, default=0)
    total_turns = Column(Integer, nullable=False, default=0)

    overall_score = Column(Integer, nullable=False)
    overall_grade = Column(String(8), nullable=False)
    headline = Column(String(512), nullable=False)
    summary_paragraph = Column(Text, nullable=False)

    metrics_json = Column(JSONB, nullable=False)
    highlights_json = Column(JSONB, nullable=True)
    # AI: per user turn — what was weak + how to correct (see TranscriptCorrection in feedback_dataclasses)
    transcript_corrections_json = Column(JSONB, nullable=True)
    # AI: skill radar, vocal/speech insights (text-inferred), focus areas, growth narrative
    growth_insights_json = Column(JSONB, nullable=True)

    talk_listen_ratio = Column(Float, nullable=True)
    average_response_time_seconds = Column(Float, nullable=True)
    filler_word_count = Column(Integer, nullable=True)
    questions_asked = Column(Integer, nullable=True)
    persona_trust_arc_json = Column(JSONB, nullable=True)

    previous_score = Column(Integer, nullable=True)
    score_delta = Column(Integer, nullable=True)
    priority_coaching_points_json = Column(JSONB, nullable=True)

    recommended_next_scenario_id = Column(String(128), nullable=True)
    recommended_next_scenario_title = Column(String(512), nullable=True)

    session = relationship("TrainingSession", back_populates="report_card")
