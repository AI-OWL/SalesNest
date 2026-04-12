"""
Lead Model - Maps to leads table for storing sales leads to research
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class Lead(Base):
    __tablename__ = "leads"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(UUID(as_uuid=True), ForeignKey("organizations.id"), nullable=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)

    # Basic info (from CRM or manual entry)
    first_name = Column(String(100), nullable=True)
    last_name = Column(String(100), nullable=True)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    company_name = Column(String(255), nullable=True)
    job_title = Column(String(255), nullable=True)
    linkedin_url = Column(Text, nullable=True)
    website = Column(Text, nullable=True)
    email_domain = Column(String(255), nullable=True)

    # Source tracking
    source = Column(
        String(50), nullable=False, default="manual"
    )  # 'manual', 'hubspot', 'salesforce', etc.
    source_id = Column(String(255), nullable=True)  # ID in source system

    # Enrichment status
    enrichment_status = Column(
        String(20), nullable=False, default="pending"
    )  # 'pending', 'in_progress', 'completed', 'failed'

    # Lead Intelligence Engine: ADF + social webhooks, PDL, etc. (see app.features.leads)
    lead_metadata = Column(JSONB, nullable=True, default=dict)

    # Timestamps
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", back_populates="leads")
    user = relationship("Profile", back_populates="leads")
    scouting_report = relationship(
        "ScoutingReport",
        back_populates="lead",
        uselist=False,
        cascade="all, delete-orphan",
    )
    training_sessions = relationship("TrainingSession", back_populates="lead")
    personality_profile = relationship(
        "PersonalityProfile",
        back_populates="lead",
        uselist=False,
        cascade="all, delete-orphan",
    )

    @property
    def full_name(self) -> str:
        """Return the full name of the lead"""
        parts = [self.first_name, self.last_name]
        return " ".join(p for p in parts if p) or "Unknown"
