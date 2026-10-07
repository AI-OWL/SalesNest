"""
Delivery coaching tables.

rep_style_profiles has no foreign keys. Skill scores, leaderboards, and Hatch
pass/fail must not join it. Coaching messages store the sentence that was shown,
not a link into the style row.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class SkillEvent(Base):
    __tablename__ = "skill_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rep_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    session_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    event_type = Column(String(64), nullable=False)
    timestamp_in_call = Column(Float, nullable=True)
    severity_or_value = Column(Float, nullable=False)
    deal_id = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class RepStyleProfile(Base):
    """Track B. Isolated on purpose: no ForeignKey columns."""

    __tablename__ = "rep_style_profiles"

    rep_id = Column(UUID(as_uuid=True), primary_key=True)
    baseline_wpm = Column(Float, nullable=True)
    baseline_pitch_range = Column(Float, nullable=True)
    baseline_energy_level = Column(String(16), nullable=True)
    baseline_pause_tendency = Column(Float, nullable=True)
    sample_count = Column(Integer, nullable=False, default=0)
    confidence_level = Column(String(16), nullable=False, default="low")
    disputed_at_sample_count = Column(Integer, nullable=True)
    recent_samples = Column(JSONB, nullable=False, default=list)
    last_updated = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class CoachingMessageShown(Base):
    __tablename__ = "coaching_messages_shown"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rep_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    session_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    message_template_id = Column(String(96), nullable=False)
    style_tag_used = Column(String(32), nullable=False)
    message_text = Column(Text, nullable=False)
    event_type = Column(String(64), nullable=True)
    shown_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    rep_marked_helpful = Column(Boolean, nullable=True)
    followup_improved = Column(Boolean, nullable=True)
