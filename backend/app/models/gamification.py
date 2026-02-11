"""
Gamification Models

Tables:
- user_gamification: per-user aggregate stats (xp, level, streak)
- xp_events: immutable XP ledger for graphs and idempotent awards
- achievements: achievement definitions
- user_achievements: per-user achievement progress/unlock state
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class UserGamification(Base):
    __tablename__ = "user_gamification"

    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), primary_key=True)

    xp_total = Column(Integer, nullable=False, default=0)
    level = Column(Integer, nullable=False, default=1)
    xp_in_level = Column(Integer, nullable=False, default=0)
    xp_to_next = Column(Integer, nullable=False, default=100)

    streak_current = Column(Integer, nullable=False, default=0)
    streak_longest = Column(Integer, nullable=False, default=0)
    last_login_date = Column(Date, nullable=True)
    # Snapchat-style: streak breaks if no activity in 24h. Add column if missing: ALTER TABLE user_gamification ADD COLUMN last_activity_at TIMESTAMPTZ;
    last_activity_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    user = relationship("Profile", back_populates="gamification")


class XpEvent(Base):
    __tablename__ = "xp_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)

    event_key = Column(String(255), nullable=False)

    event_type = Column(
        String(50), nullable=False
    )  # login, training, achievement, admin
    source_type = Column(
        String(50), nullable=True
    )  # auth, training_session, achievement
    source_id = Column(String(255), nullable=True)

    xp_amount = Column(Integer, nullable=False)
    event_metadata = Column("metadata", JSONB, nullable=True, default=dict)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    user = relationship("Profile")

    __table_args__ = (
        UniqueConstraint("user_id", "event_key", name="uq_xp_events_user_event_key"),
        Index("ix_xp_events_user_created_at", "user_id", "created_at"),
        Index("ix_xp_events_user_event_type", "user_id", "event_type"),
    )


class Achievement(Base):
    __tablename__ = "achievements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(100), nullable=False, unique=True)
    title = Column(String(255), nullable=False)
    description = Column(String(500), nullable=False)
    rarity = Column(
        String(20), nullable=False, default="common"
    )  # common, rare, epic, legendary
    category = Column(String(50), nullable=False, default="general")
    icon = Column(String(100), nullable=True)  # frontend icon key/name (optional)

    criteria = Column(JSONB, nullable=False, default=dict)
    xp_reward = Column(Integer, nullable=False, default=0)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    user_links = relationship(
        "UserAchievement", back_populates="achievement", cascade="all, delete-orphan"
    )


class UserAchievement(Base):
    __tablename__ = "user_achievements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    achievement_id = Column(
        UUID(as_uuid=True), ForeignKey("achievements.id"), nullable=False
    )

    unlocked_at = Column(DateTime(timezone=True), nullable=True)
    progress = Column(Integer, nullable=True, default=0)
    max_progress = Column(Integer, nullable=True, default=0)
    # Same reserved-name issue as above
    achievement_metadata = Column("metadata", JSONB, nullable=True, default=dict)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    user = relationship("Profile")
    achievement = relationship("Achievement", back_populates="user_links")

    __table_args__ = (
        UniqueConstraint(
            "user_id", "achievement_id", name="uq_user_achievements_user_achievement"
        ),
        Index("ix_user_achievements_user", "user_id"),
    )
