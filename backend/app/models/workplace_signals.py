"""Approved workplace intelligence signals (post-HITL)."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class WorkplaceSignal(Base):
    __tablename__ = "workplace_signals"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    intelligence_run_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workplace_intelligence_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    signal_type = Column(String(32), nullable=False)
    title = Column(String(512), nullable=False)
    summary = Column(Text, nullable=False, default="")
    evidence_event_ids = Column(JSONB, nullable=False, default=list)
    metadata_json = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
