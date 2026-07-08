"""Append-only DNA LLM usage events for cost tracking."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String
from sqlalchemy.dialects.postgresql import UUID

from . import Base


class DnaLlmUsageEvent(Base):
    __tablename__ = "dna_llm_usage_events"
    __table_args__ = (
        Index("idx_dna_llm_usage_events_org_created", "organization_id", "created_at"),
        Index("idx_dna_llm_usage_events_source_created", "source", "created_at"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    source = Column(String(32), nullable=False)
    input_tokens = Column(Integer, nullable=False, default=0)
    output_tokens = Column(Integer, nullable=False, default=0)
    model = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
