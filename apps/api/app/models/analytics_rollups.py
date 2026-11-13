"""Rebuildable analytics rollup tables (analytics_v2_foundation migration)."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class AnalyticsRepDaily(Base):
    __tablename__ = "analytics_rep_daily"

    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    day = Column(Date, primary_key=True)
    sessions_completed = Column(Integer, nullable=False, default=0)
    practice_seconds = Column(Integer, nullable=False, default=0)
    scored_sessions = Column(Integer, nullable=False, default=0)
    avg_overall_score = Column(Numeric, nullable=True)
    skill_scores = Column(JSONB, nullable=False, default=dict)
    modules_completed = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class AnalyticsVoiceSession(Base):
    __tablename__ = "analytics_voice_session"

    session_id = Column(
        UUID(as_uuid=True), ForeignKey("training_sessions.id", ondelete="CASCADE"), primary_key=True
    )
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    ended_at = Column(DateTime(timezone=True), nullable=False)
    wpm = Column(Numeric, nullable=True)
    fillers_per_min = Column(Numeric, nullable=True)
    talk_ratio_pct = Column(Numeric, nullable=True)
    longest_monologue_s = Column(Numeric, nullable=True)
    latency_median_s = Column(Numeric, nullable=True)
    dead_air_s = Column(Numeric, nullable=True)
    dead_air_count = Column(Integer, nullable=True)
    interruptions = Column(Integer, nullable=True)
    pitch_var_rel = Column(Numeric, nullable=True)
    volume_cv = Column(Numeric, nullable=True)
    audio_quality = Column(String(32), nullable=False, default="unknown")
    excluded_reason = Column(Text, nullable=True)
    filler_top = Column(JSONB, nullable=False, default=list)
    metrics_version = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
