"""
Persona Model - Maps to personas table
"""

import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, Column, DateTime, Float, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class Persona(Base):
    __tablename__ = "personas"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    industry = Column(String, nullable=False)
    disc_type = Column(String, nullable=False)  # D, I, S, C (legacy)
    # 16 Personality type (e.g., "ENTJ-A", "INFP-T")
    personality_type_16 = Column(
        String,
        nullable=True,
        comment="16 personality type with modifier (e.g., ENTJ-A, INFP-T)",
    )
    # Persona cluster (e.g., Strategist, Explorer, Supporter, Doer, or any custom cluster)
    persona_cluster = Column(
        String,
        nullable=True,
        comment="Persona cluster (e.g., Strategist, Explorer, Supporter, Doer, or any custom cluster)",
    )
    # Big 5 trait scores (JSONB: {openness, conscientiousness, extraversion, agreeableness, neuroticism})
    big5_traits = Column(
        JSONB,
        nullable=True,
        default=dict,
        comment="Big 5 personality traits (0-100 each)",
    )
    # Source lead ID if persona was generated from a lead
    source_lead_id = Column(
        UUID(as_uuid=True),
        nullable=True,
        comment="ID of lead this persona was generated from",
    )
    emotion_profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("emotion_profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    vad_valence = Column(Float, nullable=True)
    vad_arousal = Column(Float, nullable=True)
    vad_dominance = Column(Float, nullable=True)
    dominant_emotion = Column(String(64), nullable=True)
    emotion_trajectory = Column(JSONB, nullable=True)
    gender = Column(String, nullable=True)  # male, female, non-binary
    age_range = Column(String, nullable=True)
    tone = Column(String, nullable=True)
    objection_patterns = Column(ARRAY(String), nullable=True, default=list)
    background = Column(Text, nullable=True)
    system_prompt = Column(Text, nullable=False)
    is_active = Column(Boolean, nullable=True, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    training_sessions = relationship("TrainingSession", back_populates="persona")
