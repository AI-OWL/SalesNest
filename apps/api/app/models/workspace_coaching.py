"""Workspace coaching alerts and identity link models."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class WorkspaceCoachingAlert(Base):
    __tablename__ = "workspace_coaching_alerts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    status = Column(String(32), nullable=False, default="pending")
    severity = Column(String(16), nullable=False, default="medium")
    attention_type = Column(String(32), nullable=False, default="needs_training")
    pattern_key = Column(String(128), nullable=False)
    title = Column(String(512), nullable=False)
    summary = Column(Text, nullable=True)
    suggested_focus = Column(Text, nullable=True)
    signal_count = Column(Integer, nullable=False, default=0)
    evidence = Column(JSONB, nullable=False, default=list)
    affected_profile_ids = Column(JSONB, nullable=False, default=list)
    providers = Column(JSONB, nullable=False, default=list)
    cluster_data = Column(JSONB, nullable=False, default=dict)
    sync_run_id = Column(
        UUID(as_uuid=True), ForeignKey("workspace_sync_runs.id", ondelete="SET NULL")
    )
    connection_id = Column(
        UUID(as_uuid=True), ForeignKey("workspace_connections.id", ondelete="SET NULL")
    )
    course_id = Column(UUID(as_uuid=True), ForeignKey("hatch_courses.id", ondelete="SET NULL"))
    generation_job_id = Column(UUID(as_uuid=True), nullable=True)
    reviewed_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"))
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    dismissed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class WorkspaceIdentityLink(Base):
    __tablename__ = "workspace_identity_links"
    __table_args__ = (
        UniqueConstraint(
            "organization_id",
            "provider",
            "external_user_id",
            name="workspace_identity_links_unique",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    external_user_id = Column(String(256), nullable=False)
    profile_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"))
    display_name = Column(String(256), nullable=True)
    email = Column(String(320), nullable=True)
    link_metadata = Column("metadata", JSONB, nullable=False, default=dict)
    last_seen_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
