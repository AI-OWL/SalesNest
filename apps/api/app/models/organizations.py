"""
Organization Model - Maps to organizations table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    parent_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    kind = Column(String(20), nullable=False, default="dealership")
    brand = Column(String(80), nullable=True)
    location_name = Column(String(255), nullable=True)
    location_city = Column(String(120), nullable=True)
    location_region = Column(String(120), nullable=True)
    # IANA timezone for day bucketing (analytics_v2_foundation migration).
    timezone = Column(String(64), nullable=True)
    industry = Column(String, nullable=True)
    settings = Column(JSONB, nullable=True, default=dict)
    what_selling = Column(Text, nullable=True)
    team_size = Column(Integer, nullable=True)
    lead_acquisition_methods = Column(JSONB, nullable=True, default=list)
    team_comparison_enabled = Column(Boolean, nullable=True, default=True)
    hatch_enabled = Column(Boolean, nullable=True, default=False)
    stripe_customer_id = Column(String, nullable=True)
    stripe_subscription_id = Column(String, nullable=True)
    subscription_status = Column(String, nullable=True)
    connection_method = Column(String(20), nullable=True)
    dna_setup_mode = Column(String(20), nullable=True)
    dna_assignee_email = Column(String(255), nullable=True)
    dna_completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    profiles = relationship(
        "Profile",
        back_populates="organization",
        foreign_keys="Profile.organization_id",
    )
    leads = relationship("Lead", back_populates="organization")
    crm_connections = relationship(
        "CRMConnection", back_populates="organization", cascade="all, delete-orphan"
    )
    workspace_connections = relationship(
        "WorkspaceConnection", back_populates="organization", cascade="all, delete-orphan"
    )
    company_dna = relationship("CompanyDna", back_populates="organization", uselist=False)
    hatch_config = relationship("HatchConfig", back_populates="organization", uselist=False)
    team_invitations = relationship(
        "TeamInvitation", back_populates="organization", cascade="all, delete-orphan"
    )
    team_invite_links = relationship(
        "TeamInviteLink", back_populates="organization", cascade="all, delete-orphan"
    )
    rep_personal_setups = relationship("RepPersonalSetup", back_populates="organization")
    hatch_courses = relationship("HatchCourse", back_populates="organization")
    hatch_enrollments = relationship("HatchEnrollment", back_populates="organization")
    hatch_placement_configs = relationship("HatchPlacementConfig", back_populates="organization")
