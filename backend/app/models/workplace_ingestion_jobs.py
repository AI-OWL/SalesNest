"""
Workplace Ingestion Job Model - Tracks ingestion/backfill job execution.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class WorkplaceIngestionJob(Base):
    __tablename__ = "workplace_ingestion_jobs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    connection_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workplace_connections.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    initiated_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    # queued, processing, succeeded, failed
    status = Column(String(32), nullable=False, default="queued", index=True)
    mode = Column(String(32), nullable=False, default="incremental")  # backfill, incremental, manual

    window_start = Column(DateTime(timezone=True), nullable=True)
    window_end = Column(DateTime(timezone=True), nullable=True)
    events_created = Column(Integer, nullable=False, default=0)
    events_updated = Column(Integer, nullable=False, default=0)
    retries_count = Column(Integer, nullable=False, default=0)
    error_detail = Column(Text, nullable=True)
    intelligence_job_enqueued = Column(Boolean, nullable=False, default=False)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    organization = relationship("Organization", backref="workplace_ingestion_jobs")
    connection = relationship("WorkplaceConnection", backref="ingestion_jobs")
    initiated_by = relationship("Profile", foreign_keys=[initiated_by_id])

