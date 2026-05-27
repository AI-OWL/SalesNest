"""Evidence ledger rows for verified workplace intelligence claims."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class WorkplaceEvidenceLedger(Base):
    __tablename__ = "workplace_evidence_ledgers"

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
    claim_type = Column(String(32), nullable=False)
    claim_text = Column(Text, nullable=False)
    citations = Column(JSONB, nullable=False, default=list)
    confidence = Column(Numeric(5, 4), nullable=True)
    verification_status = Column(String(32), nullable=False, default="verified")
    retrieval_path = Column(JSONB, nullable=False, default=list)
    supporting_evidence = Column(JSONB, nullable=False, default=list)
    contradictions = Column(JSONB, nullable=False, default=list)
    metadata_json = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
