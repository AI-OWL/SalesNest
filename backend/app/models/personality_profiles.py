"""
Personality Profile Model - Stores Big Five and 16 Personalities classification results
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class PersonalityProfile(Base):
    """
    Personality profile for a lead.

    Stores Big Five scores and 16 Personalities classification.
    One profile per lead.
    """

    __tablename__ = "personality_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(
        UUID(as_uuid=True),
        ForeignKey("leads.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    # Big Five Personality Traits (0-100 scale)
    openness = Column(Float, nullable=True)  # Openness to experience
    conscientiousness = Column(Float, nullable=True)
    extraversion = Column(Float, nullable=True)
    agreeableness = Column(Float, nullable=True)
    neuroticism = Column(Float, nullable=True)  # Emotional stability (inverted)

    # 16 Personalities Classification
    personality_type = Column(String(10), nullable=True)  # e.g., "INTJ-A", "ENFP-T"
    personality_type_name = Column(String(100), nullable=True)  # e.g., "The Architect"
    personality_type_description = Column(Text, nullable=True)

    # Confidence scores (0.0-1.0)
    big_five_confidence = Column(Float, nullable=True)
    personality_type_confidence = Column(Float, nullable=True)

    # Raw analysis data (stored as JSONB for flexibility)
    raw_analysis = Column(
        JSONB, nullable=True, default=dict
    )  # Original AI analysis output
    evidence = Column(
        JSONB, nullable=True, default=dict
    )  # Supporting evidence for classification

    # Processing metadata
    enrichment_status = Column(
        String(20), nullable=False, default="pending"
    )  # 'pending', 'in_progress', 'completed', 'failed'
    enrichment_error = Column(Text, nullable=True)  # Error message if enrichment failed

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

    # Relationships
    lead = relationship("Lead", back_populates="personality_profile")
