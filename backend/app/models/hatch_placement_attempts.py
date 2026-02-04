"""
HatchPlacementAttempt Model - Tracks a user's placement assessment
attempt including quiz answers, call results, and final module scores.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchPlacementAttempt(Base):
    __tablename__ = "hatch_placement_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Attempt lifecycle: "in_progress" | "completed"
    status = Column(String(20), nullable=False, default="in_progress")

    # --- Quiz ---
    quiz_submitted = Column(Boolean, nullable=False, default=False)

    # Array of: { "question_index": int, "selected": int, "correct": bool }
    quiz_answers = Column(JSONB, nullable=True, default=list)

    # Overall quiz score (0.0 - 1.0)
    quiz_score = Column(Float, nullable=True)

    # Per-module quiz scores: { "<module_id>": float }
    quiz_module_scores = Column(JSONB, nullable=True)

    # --- Calls ---
    calls_completed = Column(Integer, nullable=False, default=0)

    # Array of:
    # {
    #   "scenario_index": int,
    #   "training_session_id": str (UUID),
    #   "score": float (0.0 - 1.0),
    #   "objectives_met": { "<objective>": bool },
    #   "module_scores": { "<module_id>": float }
    # }
    call_results = Column(JSONB, nullable=True, default=list)

    # --- Combined ---
    # Per-module combined scores (quiz + calls): { "<module_id>": float }
    overall_module_scores = Column(JSONB, nullable=True)

    # Array of module UUID strings that were skipped
    skipped_module_ids = Column(JSONB, nullable=False, default=list)

    # Timestamps
    started_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    completed_at = Column(DateTime(timezone=True), nullable=True)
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
    user = relationship("Profile", back_populates="hatch_placement_attempts")
    enrollment = relationship(
        "HatchEnrollment",
        back_populates="placement_attempt",
        foreign_keys=[enrollment_id],
    )
