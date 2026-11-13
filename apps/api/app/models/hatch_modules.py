"""
HatchModule Model - Maps to hatch_modules table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchModule(Base):
    __tablename__ = "hatch_modules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    order_index = Column(Integer, nullable=False, default=0)
    is_required = Column(Boolean, nullable=False, default=True)
    has_milestone_call = Column(Boolean, nullable=False, default=False)
    has_assessment_quiz = Column(Boolean, nullable=False, default=False)
    milestone_call_config = Column(JSONB, nullable=True)
    assessment_quiz_config = Column(JSONB, nullable=True)
    # Static block flow: list of screen types (e.g. ["intro", "read", "quiz", "complete"])
    # When set, content generation must produce exactly these types in order.
    block_flow = Column(JSONB, nullable=True)  # list of strings (screen types)
    archetype = Column(String(32), nullable=True)  # 'arena' = Module 4 adaptive loop; null = static
    module_metadata = Column(JSONB, nullable=False, default=dict)
    objectives = Column(JSONB, nullable=False, default=list)
    certification_gate = Column(JSONB, nullable=False, default=dict)
    estimated_minutes = Column(Integer, nullable=True)
    version = Column(Integer, nullable=False, default=1)
    status = Column(
        String(20), nullable=False, default="draft"
    )  # draft, ready, in_review, needs_review
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    course = relationship("HatchCourse", back_populates="modules")
    content_blocks = relationship(
        "HatchModuleContentBlock",
        back_populates="module",
        cascade="all, delete-orphan",
        order_by="HatchModuleContentBlock.order_index",
    )
    progress_records = relationship(
        "HatchModuleProgress",
        back_populates="module",
        cascade="all, delete-orphan",
    )
