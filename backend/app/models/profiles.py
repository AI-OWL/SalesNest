"""
Profile Model - Maps to profiles table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # Note: Supabase `profiles` commonly stores email; frontend inserts it on signup.
    email = Column(String(255), nullable=True, unique=False)
    full_name = Column(String, nullable=True)
    organization_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    # Role taxonomy (RBAC):
    # - salesrep (default), manager, admin, superadmin
    # Legacy values like 'rep'/'user' are normalized in RBAC.
    role = Column(String, nullable=False, default="salesrep")
    onboarding_completed = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    # Relationships
    organization = relationship("Organization", back_populates="profiles")
    training_sessions = relationship("TrainingSession", back_populates="user")
    leads = relationship("Lead", back_populates="user")
    gamification = relationship(
        "UserGamification", back_populates="user", uselist=False, cascade="all, delete-orphan"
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
