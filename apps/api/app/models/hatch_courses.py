"""
HatchCourse Model - Maps to hatch_courses table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchCourse(Base):
    __tablename__ = "hatch_courses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    # Optional cohort tag from library course generation (new_hire, experienced, manager, all_reps, mixed)
    library_audience = Column(String(32), nullable=True)
    blueprint = Column(JSONB, nullable=True)
    blueprint_status = Column(String(32), nullable=True)
    status = Column(String(20), nullable=False, default="draft")  # draft, published, archived
    version = Column(String(20), nullable=False, default="1")
    # Integer snapshot for attempts. `version` above stays the existing string label.
    content_version = Column(Integer, nullable=False, default=1)
    goal = Column(Text, nullable=True)
    outcomes = Column(JSONB, nullable=False, default=list)
    trigger = Column(Text, nullable=True)
    difficulty = Column(String(32), nullable=True)
    health_score = Column(Float, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    published_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", back_populates="hatch_courses")
    creator = relationship("Profile", back_populates="created_hatch_courses")
    modules = relationship(
        "HatchModule",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="HatchModule.order_index",
    )
    enrollments = relationship(
        "HatchEnrollment",
        back_populates="course",
        cascade="all, delete-orphan",
    )
    conversations = relationship(
        "HatchCourseConversation",
        back_populates="course",
        cascade="all, delete-orphan",
    )
    hatch_placement_config = relationship(
        "HatchPlacementConfig", back_populates="course", uselist=False
    )
