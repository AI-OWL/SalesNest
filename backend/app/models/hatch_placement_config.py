"""
HatchPlacementConfig Model - Stores placement assessment configuration
for a course within an organization.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchPlacementConfig(Base):
    __tablename__ = "hatch_placement_config"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Master toggle
    enabled = Column(Boolean, nullable=False, default=False)

    # Score threshold (0.0 - 1.0) needed to skip a module
    placement_threshold = Column(Float, nullable=False, default=0.8)

    # AI-generated quiz content
    # Array of objects:
    # {
    #   "question": str,
    #   "options": [str, str, str, str],
    #   "correct_index": int,
    #   "module_ids": [UUID str, ...],
    #   "competency": str
    # }
    quiz_questions = Column(JSONB, nullable=True, default=list)

    # AI-generated call scenarios (exactly 3)
    # Array of objects:
    # {
    #   "title": str,
    #   "description": str,
    #   "persona_config": {
    #       "name": str,
    #       "role": str,
    #       "company": str,
    #       "personality": str,
    #       "system_prompt": str
    #   },
    #   "objectives": [str, ...],
    #   "module_ids": [UUID str, ...],
    #   "competency": str,
    #   "duration_seconds": int
    # }
    call_scenarios = Column(JSONB, nullable=True, default=list)

    # Module UUIDs that can never be skipped via placement
    never_skip_module_ids = Column(JSONB, nullable=False, default=list)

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
    organization = relationship(
        "Organization", back_populates="hatch_placement_configs"
    )
    course = relationship("HatchCourse", back_populates="hatch_placement_config")
