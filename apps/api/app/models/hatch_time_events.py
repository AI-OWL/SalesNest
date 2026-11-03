"""Per-lesson time-on-task for Course Analytics."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID

from . import Base


class HatchTimeEvent(Base):
    __tablename__ = "hatch_time_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    block_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_content_blocks.id", ondelete="SET NULL"),
        nullable=True,
    )
    activity_type = Column(String(20), nullable=False)
    seconds = Column(Integer, nullable=False)
    occurred_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
