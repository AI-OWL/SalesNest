"""
Session Transcript Model - Maps to public.session_transcripts table
"""
from sqlalchemy import Column, String, DateTime, Text, ForeignKey, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from . import Base


class Speaker(str, enum.Enum):
    USER = "user"
    AI = "ai"


class SessionTranscript(Base):
    __tablename__ = "session_transcripts"
    __table_args__ = {"schema": "public"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey("public.training_sessions.id"), nullable=False)
    speaker = Column(SQLEnum(Speaker), nullable=False)
    message = Column(Text, nullable=False)
    timestamp = Column(DateTime, nullable=False, default=datetime.utcnow)
    audio_url = Column(String, nullable=True)
    metadata = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    # Relationships
    session = relationship("TrainingSession", back_populates="transcripts")
