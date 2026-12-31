"""Course builder RAG persistence models."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class ConnectorAccount(Base):
    __tablename__ = "connector_accounts"
    __table_args__ = (
        UniqueConstraint("organization_id", "provider", name="connector_accounts_org_provider_uq"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    provider = Column(String(32), nullable=False)
    status = Column(String(20), nullable=False, default="disconnected")
    encrypted_tokens_ref = Column(Text, nullable=True)
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    metadata_json = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class CourseBuilderCourse(Base):
    __tablename__ = "course_builder_courses"

    id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_courses.id", ondelete="CASCADE"), primary_key=True
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    scope_json = Column(JSONB, nullable=False, default=dict)
    grounding_mode = Column(String(20), nullable=False, default="hybrid")
    media_config_json = Column(JSONB, nullable=False, default=dict)
    brand_json = Column(JSONB, nullable=False, default=dict)
    status = Column(String(20), nullable=False, default="draft")
    citation_coverage = Column(Numeric(5, 2), nullable=False, default=0)
    created_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"))
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class CourseSource(Base):
    __tablename__ = "course_sources"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_draft_id = Column(
        UUID(as_uuid=True),
        ForeignKey("course_builder_courses.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    source_type = Column(String(20), nullable=False)
    provider = Column(String(32), nullable=True)
    external_id = Column(Text, nullable=True)
    title = Column(Text, nullable=False)
    storage_path = Column(Text, nullable=True)
    mime_type = Column(String(120), nullable=True)
    ingestion_status = Column(String(20), nullable=False, default="queued")
    chunk_count = Column(Integer, nullable=False, default=0)
    checksum = Column(String(64), nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class DocumentChunk(Base):
    __tablename__ = "document_chunks"
    __table_args__ = (
        UniqueConstraint("source_id", "chunk_index", name="document_chunks_source_idx_uq"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source_id = Column(
        UUID(as_uuid=True), ForeignKey("course_sources.id", ondelete="CASCADE"), nullable=False
    )
    course_draft_id = Column(
        UUID(as_uuid=True),
        ForeignKey("course_builder_courses.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    chunk_index = Column(Integer, nullable=False)
    content = Column(Text, nullable=False)
    metadata_json = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class CourseBuilderModule(Base):
    __tablename__ = "course_builder_modules"
    __table_args__ = (
        UniqueConstraint("course_id", "order_index", name="course_builder_modules_order_uq"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("course_builder_courses.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    order_index = Column(Integer, nullable=False, default=0)
    title = Column(Text, nullable=False)
    sections_json = Column(JSONB, nullable=False, default=list)
    key_talking_points = Column(JSONB, nullable=False, default=list)
    objection_drills = Column(JSONB, nullable=False, default=list)
    quiz_items = Column(JSONB, nullable=False, default=list)
    citations_json = Column(JSONB, nullable=False, default=list)
    approval_status = Column(String(20), nullable=False, default="pending")
    grounding_score = Column(Numeric(5, 2), nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class CourseAssignment(Base):
    __tablename__ = "course_assignments"
    __table_args__ = (
        UniqueConstraint("course_id", "target_type", "target_id", name="course_assignments_unique"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("course_builder_courses.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    target_type = Column(String(12), nullable=False)
    target_id = Column(UUID(as_uuid=True), nullable=False)
    assigned_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"))
    due_at = Column(DateTime(timezone=True), nullable=True)
    notify_channels = Column(JSONB, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
