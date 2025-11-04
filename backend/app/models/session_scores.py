"""
Session Score Model - Maps to public.session_scores table
"""
from sqlalchemy import Column, DateTime, ForeignKey, Numeric, ARRAY, String
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from . import Base


class SessionScore(Base):
    __tablename__ = "session_scores"
    __table_args__ = {"schema": "public"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(UUID(as_uuid=True), ForeignKey("public.training_sessions.id"), nullable=False, unique=True)
    tonality_score = Column(Numeric(5, 2), nullable=True)
    pacing_score = Column(Numeric(5, 2), nullable=True)
    objection_handling_score = Column(Numeric(5, 2), nullable=True)
    talk_listen_ratio = Column(Numeric(5, 2), nullable=True)
    overall_score = Column(Numeric(5, 2), nullable=True)
    feedback = Column(JSONB, nullable=False, default=dict)
    strengths = Column(ARRAY(String), nullable=True)
    improvements = Column(ARRAY(String), nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    session = relationship("TrainingSession", back_populates="scores")
