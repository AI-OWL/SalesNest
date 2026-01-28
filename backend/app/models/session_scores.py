"""
Session Score Model - Maps to session_scores table
"""

import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Column, DateTime, ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class SessionScore(Base):
    __tablename__ = "session_scores"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("training_sessions.id"),
        nullable=False,
        unique=True,
    )
    tonality_score = Column(Numeric(5, 2), nullable=True)
    pacing_score = Column(Numeric(5, 2), nullable=True)
    objection_handling_score = Column(Numeric(5, 2), nullable=True)
    talk_listen_ratio = Column(Numeric(5, 2), nullable=True)
    overall_score = Column(Numeric(5, 2), nullable=True)
    feedback = Column(JSONB, nullable=True, default=dict)
    strengths = Column(ARRAY(String), nullable=True)
    improvements = Column(ARRAY(String), nullable=True)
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
    session = relationship("TrainingSession", back_populates="scores")
