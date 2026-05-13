"""
HatchEnrollment Model - Maps to hatch_enrollments table
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchEnrollment(Base):
    __tablename__ = "hatch_enrollments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_version = Column(String(20), nullable=True)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(
        String(20), nullable=False, default="enrolled"
    )  # enrolled, in_progress, completed, graduated
    enrolled_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    graduated_at = Column(DateTime(timezone=True), nullable=True)

    # Placement assessment fields
    placement_completed = Column(Boolean, nullable=False, default=False)
    placement_attempt_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_placement_attempts.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Learner landing: due_date, course_tag, manager_note (see hatch_enrollment_rep_context.sql)
    rep_context = Column(JSONB, nullable=False, default=dict)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    user = relationship("Profile", back_populates="hatch_enrollments")
    course = relationship("HatchCourse", back_populates="enrollments")
    organization = relationship("Organization", back_populates="hatch_enrollments")
    module_progress = relationship(
        "HatchModuleProgress",
        back_populates="enrollment",
        cascade="all, delete-orphan",
    )
    placement_attempt = relationship(
        "HatchPlacementAttempt",
        back_populates="enrollment",
        uselist=False,
        foreign_keys="[HatchPlacementAttempt.enrollment_id]",
    )
