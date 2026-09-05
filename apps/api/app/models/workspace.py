"""
Workspace integration models — Flow B (Slack, Gmail, Google Drive, etc.)
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class WorkspaceConnection(Base):
    __tablename__ = "workspace_connections"
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "provider", name="workspace_connections_org_provider_unique"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    connection_kind = Column(String(20), nullable=False, default="workspace")
    status = Column(String(20), nullable=False, default="disconnected")
    credentials_encrypted = Column(Text, nullable=True)
    watch_enabled = Column(Boolean, nullable=False, default=False)
    sync_mode = Column(String(20), nullable=False, default="pull")
    sync_cursor = Column(JSONB, nullable=True, default=dict)
    webhook_cursor = Column(JSONB, nullable=True, default=dict)
    webhook_secret = Column(String(128), nullable=True)
    mcp_server_id = Column(String(64), nullable=True)
    last_sync_at = Column(DateTime(timezone=True), nullable=True)
    last_sync_status = Column(String(20), nullable=True)
    last_sync_error = Column(Text, nullable=True)
    metadata_ = Column("metadata", JSONB, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    organization = relationship("Organization", back_populates="workspace_connections")
    sync_runs = relationship(
        "WorkspaceSyncRun", back_populates="connection", cascade="all, delete-orphan"
    )
    ingest_events = relationship(
        "WorkspaceIngestEvent", back_populates="connection", cascade="all, delete-orphan"
    )


class WorkspaceUserConnection(Base):
    """Per-rep workspace OAuth connection (Gmail, Slack, etc.)."""

    __tablename__ = "workspace_user_connections"
    __table_args__ = (
        UniqueConstraint(
            "profile_id", "provider", name="workspace_user_connections_profile_provider_unique"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    status = Column(String(20), nullable=False, default="disconnected")
    credentials_encrypted = Column(Text, nullable=True)
    last_sync_at = Column(DateTime(timezone=True), nullable=True)
    last_sync_status = Column(String(20), nullable=True)
    last_sync_error = Column(Text, nullable=True)
    metadata_ = Column("metadata", JSONB, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    profile = relationship("Profile", backref="workspace_user_connections")


class WorkspaceSyncRun(Base):
    __tablename__ = "workspace_sync_runs"
    __table_args__ = (
        Index(
            "idx_workspace_sync_runs_org_started",
            "organization_id",
            "started_at",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    connection_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workspace_connections.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    trigger = Column(String(20), nullable=False, default="scheduled")
    mode = Column(String(20), nullable=False, default="pull")
    status = Column(String(20), nullable=False, default="running")
    started_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    events_ingested = Column(Integer, nullable=False, default=0)
    error_message = Column(Text, nullable=True)
    cursor_before = Column(JSONB, nullable=True, default=dict)
    cursor_after = Column(JSONB, nullable=True, default=dict)

    connection = relationship("WorkspaceConnection", back_populates="sync_runs")


class WorkspaceIngestEvent(Base):
    __tablename__ = "workspace_ingest_events"
    __table_args__ = (
        UniqueConstraint(
            "connection_id",
            "provider",
            "external_id",
            name="workspace_ingest_events_external_unique",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    connection_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workspace_connections.id", ondelete="CASCADE"),
        nullable=False,
    )
    sync_run_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workspace_sync_runs.id", ondelete="SET NULL"),
        nullable=True,
    )
    provider = Column(String(50), nullable=False)
    external_id = Column(String(512), nullable=False)
    event_type = Column(String(64), nullable=False)
    occurred_at = Column(DateTime(timezone=True), nullable=True)
    actor_email = Column(String(320), nullable=True)
    subject_profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    snippet = Column(Text, nullable=True)
    payload = Column(JSONB, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    connection = relationship("WorkspaceConnection", back_populates="ingest_events")


class WorkspaceDocumentChunk(Base):
    __tablename__ = "workspace_document_chunks"
    __table_args__ = (
        UniqueConstraint(
            "connection_id",
            "external_file_id",
            "chunk_index",
            name="workspace_document_chunks_unique",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    connection_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workspace_connections.id", ondelete="CASCADE"),
        nullable=False,
    )
    external_file_id = Column(String(512), nullable=False)
    chunk_index = Column(Integer, nullable=False)
    content_text = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=False)
    vector_namespace = Column(String(80), nullable=True, index=True)
    metadata_ = Column("metadata", JSONB, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class OrgMcpToolRegistry(Base):
    __tablename__ = "org_mcp_tool_registry"
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "tool_id", name="org_mcp_tool_registry_org_tool_unique"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    tool_id = Column(String(128), nullable=False)
    connector_provider = Column(String(50), nullable=False)
    mcp_server_id = Column(String(64), nullable=False)
    display_name = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    enabled = Column(Boolean, nullable=False, default=True)
    visibility_roles = Column(JSONB, nullable=False, default=["manager", "admin"])
    config = Column(JSONB, nullable=True, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class WorkspaceOAuthState(Base):
    """Short-lived PKCE OAuth state — persisted for multi-instance API safety."""

    __tablename__ = "workspace_oauth_states"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    state_token = Column(String(128), nullable=False, unique=True)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    code_verifier = Column(String(128), nullable=False)
    redirect_uri = Column(Text, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class AgentMemoryEntry(Base):
    __tablename__ = "agent_memory_entries"
    __table_args__ = (
        UniqueConstraint(
            "organization_id",
            "profile_id",
            "memory_kind",
            "memory_key",
            name="agent_memory_entries_unique",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=True,
    )
    memory_kind = Column(String(20), nullable=False)
    memory_key = Column(String(256), nullable=False)
    content = Column(JSONB, nullable=False, default=dict)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
