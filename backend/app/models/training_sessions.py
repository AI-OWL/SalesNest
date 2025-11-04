"""
Training Session Model - Maps to public.training_sessions table
"""
from sqlalchemy import Column, String, DateTime, Integer, ForeignKey, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from . import Base


class SessionType(str, enum.Enum):
    VOICE = "voice"
    TEXT = "text"


class SessionStatus(str, enum.Enum):
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    ABANDONED = "abandoned"


class TrainingSession(Base):
    __tablename__ = "training_sessions"
    __table_args__ = {"schema": "public"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), nullable=False)  # References auth.users
    persona_id = Column(UUID(as_uuid=True), ForeignKey("public.personas.id"), nullable=False)
    session_type = Column(SQLEnum(SessionType), nullable=False, default=SessionType.VOICE)
    status = Column(SQLEnum(SessionStatus), nullable=False, default=SessionStatus.IN_PROGRESS)
    started_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    duration_seconds = Column(Integer, nullable=True)
    metadata = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    user = relationship("Profile", back_populates="training_sessions", foreign_keys=[user_id])
    persona = relationship("Persona", back_populates="training_sessions")
    transcripts = relationship("SessionTranscript", back_populates="session", cascade="all, delete-orphan")
    scores = relationship("SessionScore", back_populates="session", uselist=False, cascade="all, delete-orphan")
