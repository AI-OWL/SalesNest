"""
Background job row for Hatch module → animated training video pipeline.
"""

import uuid

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from . import Base


class HatchModuleVideoJob(Base):
    __tablename__ = "hatch_module_video_jobs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    initiated_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    # queued | scripting | narrating | captioning | composing | rendering | uploading | succeeded | failed
    status = Column(String(32), nullable=False, default="queued")
    step_label = Column(String(128), nullable=True)
    progress_pct = Column(Integer, nullable=False, default=0)
    error_detail = Column(Text, nullable=True)

    scene_count = Column(Integer, nullable=True)
    script_path = Column(Text, nullable=True)
    props_path = Column(Text, nullable=True)
    local_mp4_path = Column(Text, nullable=True)
    storage_key = Column(Text, nullable=True)
    video_url = Column(Text, nullable=True)
    duration_seconds = Column(Float, nullable=True)
    content_block_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_content_blocks.id", ondelete="SET NULL"),
        nullable=True,
    )
    # True when this job was started via explicit Regenerate (force=true).
    use_llm_script = Column(Boolean, default=False, nullable=False)
    # Theory/read block this video dramatizes (per-lesson videos).
    source_block_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_content_blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)

    organization = relationship("Organization", backref="hatch_module_video_jobs")
    course = relationship("HatchCourse", backref="video_jobs")
    module = relationship("HatchModule", backref="video_jobs")
