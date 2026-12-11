"""Learner answers on lesson_sequence practice/check steps (per key point, for weak areas)."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class HatchLessonStepAttempt(Base):
    __tablename__ = "hatch_lesson_step_attempts"
    __table_args__ = (
        Index("ix_hatch_lesson_step_attempts_enrollment_block", "enrollment_id", "block_id"),
        Index("ix_hatch_lesson_step_attempts_user_module", "user_id", "module_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id", ondelete="CASCADE"),
        nullable=False,
    )
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
    )
    block_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_content_blocks.id", ondelete="CASCADE"),
        nullable=False,
    )
    lesson_key = Column(String(120), nullable=True)
    step_id = Column(String(160), nullable=False)
    step_type = Column(String(40), nullable=False)
    question_id = Column(String(160), nullable=True)
    key_point_id = Column(String(160), nullable=True)
    correct = Column(Boolean, nullable=True)
    score = Column(Float, nullable=True)
    response = Column(JSONB, nullable=True)
    feedback = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
