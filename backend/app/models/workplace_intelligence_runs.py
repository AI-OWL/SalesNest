"""Workplace intelligence run tracking (Phase 2 multi-agent)."""

from __future__ import annotations

import uuid

from sqlalchemy import Column, DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.database import Base


class WorkplaceIntelligenceRun(Base):
    __tablename__ = "workplace_intelligence_runs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ingestion_job_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workplace_ingestion_jobs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status = Column(String(32), nullable=False, default="pending")
    summary_signals = Column(JSONB, nullable=False, server_default="{}")
    coaching_patterns = Column(JSONB, nullable=False, server_default="{}")
    error_log = Column(Text, nullable=True)
    time_window_start = Column(DateTime(timezone=True), nullable=True)
    time_window_end = Column(DateTime(timezone=True), nullable=True)
    langgraph_thread_id = Column(String(128), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
