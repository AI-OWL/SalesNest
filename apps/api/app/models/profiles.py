"""
Profile Model - Maps to profiles table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Note: Supabase `profiles` commonly stores email; frontend inserts it on signup.
    email = Column(String(255), nullable=True, unique=False)
    full_name = Column(String, nullable=True)
    organization_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    role = Column(String, nullable=False, default="salesrep")  # owner | admin | salesrep
    active_unit_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    onboarding_completed = Column(Boolean, default=False)
    account_type = Column(String(20), nullable=True)
    onboarding_path = Column(String(20), nullable=True)
    onboarding_data = Column(JSONB, nullable=True)
    hatch_required = Column(Boolean, nullable=False, default=False)
    # Flock @handle; a DB trigger assigns one on insert (migrations/flock_social_layer.sql).
    handle = Column(String, nullable=True, unique=True)
    # Employment start for ramp analytics (analytics_v2_foundation migration).
    hire_date = Column(Date, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    __table_args__ = (
        Index(
            "ix_profiles_organization_id",
            "organization_id",
            postgresql_where=text("organization_id IS NOT NULL"),
        ),
    )

    # Relationships
    organization = relationship(
        "Organization",
        back_populates="profiles",
        foreign_keys=[organization_id],
    )
    active_unit = relationship("Organization", foreign_keys=[active_unit_id])
    training_sessions = relationship("TrainingSession", back_populates="user")
    leads = relationship("Lead", back_populates="user")
    gamification = relationship(
        "UserGamification",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    skill_scores = relationship("SkillScore", back_populates="rep", cascade="all, delete-orphan")
    ai_analyses = relationship("AIAnalysis", back_populates="rep", cascade="all, delete-orphan")
    manager_feedbacks_received = relationship(
        "ManagerFeedback",
        foreign_keys="ManagerFeedback.rep_id",
        back_populates="rep",
        cascade="all, delete-orphan",
    )
    manager_feedbacks_given = relationship(
        "ManagerFeedback",
        foreign_keys="ManagerFeedback.manager_id",
        back_populates="manager",
        cascade="all, delete-orphan",
    )
    sent_invitations = relationship(
        "TeamInvitation",
        foreign_keys="TeamInvitation.invited_by_id",
        back_populates="invited_by",
    )
    accepted_invitations = relationship(
        "TeamInvitation",
        foreign_keys="TeamInvitation.accepted_by_id",
        back_populates="accepted_by",
    )
    created_invite_links = relationship("TeamInviteLink", back_populates="created_by")
    personal_setup = relationship("RepPersonalSetup", back_populates="profile", uselist=False)
    created_hatch_courses = relationship("HatchCourse", back_populates="creator")
    hatch_enrollments = relationship("HatchEnrollment", back_populates="user")
    hatch_placement_attempts = relationship("HatchPlacementAttempt", back_populates="user")
