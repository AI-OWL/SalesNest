"""Approved curriculum proposals from workplace intelligence (post-HITL)."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class WorkplaceCurriculumProposal(Base):
    __tablename__ = "workplace_curriculum_proposals"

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
    module_title = Column(String(512), nullable=False)
    target_skill_gap = Column(Text, nullable=False, default="")
    outline_points = Column(JSONB, nullable=False, default=list)
    evidence_event_ids = Column(JSONB, nullable=False, default=list)
    status = Column(String(32), nullable=False, default="approved")
    metadata_json = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
