"""
Session Transcript Model - Maps to session_transcripts table
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class SessionTranscript(Base):
    __tablename__ = "session_transcripts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True), ForeignKey("training_sessions.id"), nullable=False
    )
    speaker = Column(String, nullable=False)  # user, ai
    message = Column(Text, nullable=False)
    timestamp = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    audio_url = Column(String, nullable=True)
    transcript_metadata = Column("metadata", JSONB, nullable=True, default=dict)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    # Relationships
    session = relationship("TrainingSession", back_populates="transcripts")
