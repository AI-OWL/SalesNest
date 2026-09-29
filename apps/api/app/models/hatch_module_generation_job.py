"""
Background job row for Company Information → Hatch course module scaffolding (SQS-driven).
"""

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from . import Base


class HatchModuleGenerationJob(Base):
    __tablename__ = "hatch_module_generation_jobs"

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
    # queued | processing | succeeded | failed
    status = Column(String(32), nullable=False, default="queued")
    error_detail = Column(Text, nullable=True)
    result_course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="SET NULL"),
        nullable=True,
    )
    modules_count = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    organization = relationship("Organization", backref="hatch_module_generation_jobs")
    initiated_by = relationship("Profile", foreign_keys=[initiated_by_id])
