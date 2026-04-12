"""
HatchModuleProgress Model - Maps to hatch_module_progress table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchModuleProgress(Base):
    __tablename__ = "hatch_module_progress"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(
        String(20), nullable=False, default="not_started"
    )  # not_started, in_progress, completed
    content_blocks_completed = Column(JSONB, nullable=False, default=list)
    milestone_call_passed = Column(Boolean, nullable=True)
    milestone_call_score = Column(Float, nullable=True)
    milestone_call_attempts = Column(Integer, nullable=False, default=0)
    assessment_quiz_passed = Column(Boolean, nullable=True)
    assessment_quiz_score = Column(Float, nullable=True)
    assessment_quiz_attempts = Column(Integer, nullable=False, default=0)
    time_spent_seconds = Column(Integer, nullable=False, default=0)

    # True if this module was skipped via placement assessment
    placed_out = Column(Boolean, nullable=False, default=False)

    module_practice = Column(JSONB, nullable=False, default=dict)

    # Module 4 arena: persistent state (ArenaState as JSONB)
    arena_state = Column(JSONB, nullable=True)
    arena_state_version = Column(Integer, nullable=False, default=0)

    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    enrollment = relationship("HatchEnrollment", back_populates="module_progress")
    module = relationship("HatchModule", back_populates="progress_records")
    quiz_attempts = relationship(
        "HatchQuizAttempt",
        back_populates="module_progress",
        cascade="all, delete-orphan",
    )
    call_attempts = relationship(
        "HatchCallAttempt",
        back_populates="module_progress",
        cascade="all, delete-orphan",
    )
