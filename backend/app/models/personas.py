"""
Persona Model - Maps to public.personas table
"""
from sqlalchemy import Column, String, DateTime, Boolean, Text, ARRAY, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from . import Base


class DISCType(str, enum.Enum):
    D = "D"  # Dominant
    I = "I"  # Influential
    S = "S"  # Steady
    C = "C"  # Conscientious


class Gender(str, enum.Enum):
    MALE = "male"
    FEMALE = "female"
    NON_BINARY = "non-binary"


class Persona(Base):
    __tablename__ = "personas"
    __table_args__ = {"schema": "public"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    industry = Column(String, nullable=False)
    disc_type = Column(SQLEnum(DISCType), nullable=False)
    gender = Column(SQLEnum(Gender), nullable=True)
    age_range = Column(String, nullable=True)
    tone = Column(String, nullable=True)
    objection_patterns = Column(ARRAY(String), nullable=False, default=list)
    background = Column(Text, nullable=True)
    system_prompt = Column(Text, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    training_sessions = relationship("TrainingSession", back_populates="persona")
