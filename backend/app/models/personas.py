"""
Persona Model - Maps to personas table
"""

import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, Column, DateTime, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class Persona(Base):
    __tablename__ = "personas"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    industry = Column(String, nullable=False)
    disc_type = Column(String, nullable=False)  # D, I, S, C
    gender = Column(String, nullable=True)  # male, female, non-binary
    age_range = Column(String, nullable=True)
    tone = Column(String, nullable=True)
    objection_patterns = Column(ARRAY(String), nullable=True, default=list)
    background = Column(Text, nullable=True)
    system_prompt = Column(Text, nullable=False)
    is_active = Column(Boolean, nullable=True, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    # Relationships
    training_sessions = relationship("TrainingSession", back_populates="persona")
