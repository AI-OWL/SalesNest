"""
HatchQuizAttempt Model - Maps to hatch_quiz_attempts table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchQuizAttempt(Base):
    __tablename__ = "hatch_quiz_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_progress_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_progress.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    quiz_type = Column(String(20), nullable=False)  # inline, assessment
    block_id = Column(UUID(as_uuid=True), nullable=True)
    answers = Column(JSONB, nullable=False, default=list)
    score = Column(Float, nullable=True)
    passed = Column(Boolean, nullable=True)
    attempt_no = Column(Integer, nullable=True)
    status = Column(String(32), nullable=True)
    threshold_snapshot = Column(Float, nullable=True)
    content_version = Column(Integer, nullable=True)
    idempotency_key = Column(String(128), nullable=True)
    per_objective = Column(JSONB, nullable=False, default=dict)
    diagnosis = Column(String(32), nullable=True)
    carried_over = Column(JSONB, nullable=False, default=list)
    relearn_completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    module_progress = relationship("HatchModuleProgress", back_populates="quiz_attempts")
    items = relationship(
        "HatchQuizAttemptItem",
        back_populates="attempt",
        cascade="all, delete-orphan",
    )
