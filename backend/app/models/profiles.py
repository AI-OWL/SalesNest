"""
Profile Model - Maps to profiles table
"""
from sqlalchemy import Column, String, DateTime, ForeignKey, Boolean, Integer, CheckConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from . import Base


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    full_name = Column(String, nullable=True)
    organization_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    role = Column(String, nullable=False, default="rep")  # rep, manager, admin
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Preference columns
    show_on_leaderboard = Column(Boolean, nullable=False, default=True)
    profile_visibility = Column(String, nullable=False, default="public")
    share_statistics = Column(Boolean, nullable=False, default=True)
    default_difficulty = Column(String, nullable=False, default="intermediate")
    preferred_industries = Column(JSONB, nullable=False, default=list)
    session_duration_preference = Column(Integer, nullable=False, default=15)
    daily_reminders = Column(Boolean, nullable=False, default=True)
    achievement_notifications = Column(Boolean, nullable=False, default=True)
    milestone_alerts = Column(Boolean, nullable=False, default=True)
    theme = Column(String, nullable=False, default="system")
    show_streak = Column(Boolean, nullable=False, default=True)
    show_success_rate = Column(Boolean, nullable=False, default=True)

    # Constraints
    __table_args__ = (
        CheckConstraint(
            "profile_visibility IN ('public', 'private')",
            name="check_profile_visibility"
        ),
        CheckConstraint(
            "default_difficulty IN ('beginner', 'intermediate', 'advanced')",
            name="check_default_difficulty"
        ),
        CheckConstraint(
            "theme IN ('light', 'dark', 'system')",
            name="check_theme"
        ),
    )

    # Relationships
    organization = relationship("Organization", back_populates="profiles")
    training_sessions = relationship("TrainingSession", back_populates="user")
    leads = relationship("Lead", back_populates="user")
