"""
Scouting Report Model - Maps to scouting_reports table for AI-generated lead intelligence
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    DECIMAL,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class ScoutingReport(Base):
    __tablename__ = "scouting_reports"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(
        UUID(as_uuid=True),
        ForeignKey("leads.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    # Structured research data (JSONB for flexibility)
    professional_background = Column(JSONB, nullable=True, default=dict)
    personality_profile = Column(JSONB, nullable=True, default=dict)
    conversation_starters = Column(JSONB, nullable=True, default=dict)
    social_profiles = Column(JSONB, nullable=True, default=dict)

    # AI-generated content
    executive_summary = Column(Text, nullable=True)
    recommended_approach = Column(Text, nullable=True)
    predicted_disc_type = Column(String(1), nullable=True)  # D, I, S, or C
    communication_tips = Column(ARRAY(String), nullable=True, default=list)
    topics_to_avoid = Column(ARRAY(String), nullable=True, default=list)

    # Metadata
    data_sources = Column(ARRAY(String), nullable=True, default=list)
    confidence_score = Column(DECIMAL(3, 2), nullable=True)  # 0.00 - 1.00
    total_cost_cents = Column(Integer, nullable=True, default=0)
    research_duration_ms = Column(Integer, nullable=True)

    # Timestamps
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
    expires_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    lead = relationship("Lead", back_populates="scouting_report")
