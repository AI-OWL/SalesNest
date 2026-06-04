"""Background job for Library → Hatch course generation (DB-backed, pollable)."""

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from . import Base


class HatchLibraryCourseGenerationJob(Base):
    __tablename__ = "hatch_library_course_generation_jobs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    initiated_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # queued | running | complete | failed
    status = Column(String(32), nullable=False, default="queued")
    progress_pct = Column(Integer, nullable=False, default=0)
    current_step = Column(Integer, nullable=False, default=0)
    step_label = Column(Text, nullable=True)
    error_detail = Column(Text, nullable=True)
    content_warning = Column(Text, nullable=True)
    module_count = Column(Integer, nullable=True)
    modules_with_lessons = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    organization = relationship("Organization", backref="hatch_library_course_generation_jobs")
    initiated_by = relationship("Profile", foreign_keys=[initiated_by_id])
    course = relationship("HatchCourse", foreign_keys=[course_id])
