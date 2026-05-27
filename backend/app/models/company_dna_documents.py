"""
Company DNA Document Model.

Phase 2.5: store Company DNA uploaded documents (redacted-only text) so they
can be used as evidence inside the Workplace-only RAG pipeline.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class CompanyDnaDocument(Base):
    __tablename__ = "company_dna_documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    uploaded_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    filename = Column(Text, nullable=False)
    content_type = Column(Text, nullable=False)
    extracted_text_redacted = Column(Text, nullable=False)
    char_count = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    chunks = relationship("CompanyDnaDocumentChunk", back_populates="document")

    __table_args__ = (
        Index("idx_company_dna_documents_org_created", "organization_id", "created_at"),
    )

