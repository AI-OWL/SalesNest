"""
Company DNA Document Chunk Model.

Phase 2.5: redacted document chunk storage used as evidence items inside
the Workplace-only RAG context-pack.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class CompanyDnaDocumentChunk(Base):
    __tablename__ = "company_dna_document_chunks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_id = Column(
        UUID(as_uuid=True),
        ForeignKey("company_dna_documents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    chunk_index = Column(Integer, nullable=False, default=0)

    # Evidence identity / provenance fields (align with workplace context-pack contract)
    provider = Column(String(64), nullable=False, default="company_dna_document", index=True)
    section_name = Column(String(255), nullable=False, default="document")
    page_number = Column(Integer, nullable=True)
    trust_score = Column(Numeric(5, 4), nullable=True)

    author_external_id = Column(String(255), nullable=True, index=True)
    author_email = Column(String(255), nullable=True, index=True)
    author_display_name = Column(String(255), nullable=True)

    thread_id = Column(String(255), nullable=True, index=True)
    channel_name = Column(String(255), nullable=True)

    occurred_at = Column(DateTime(timezone=True), nullable=False, index=True)
    body_redacted = Column(Text, nullable=False)

    metadata_json = Column(JSONB, nullable=False, default=dict)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    document = relationship("CompanyDnaDocument", back_populates="chunks")

    __table_args__ = (
        Index(
            "idx_company_dna_document_chunks_org_occurred",
            "organization_id",
            "occurred_at",
        ),
        Index("idx_company_dna_document_chunks_doc", "document_id"),
    )

