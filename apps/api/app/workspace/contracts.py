"""
Cross-service workspace contracts. Connectors emit IngestEventV1; ingestion persists them.
"""

from datetime import datetime, timedelta
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class WorkspaceProviderId(str, Enum):
    GOOGLE_DRIVE = "google_drive"
    GOOGLE_GMAIL = "google_gmail"
    GOOGLE_CALENDAR = "google_calendar"
    GOOGLE_CHAT = "google_chat"
    SLACK = "slack"
    OUTLOOK = "outlook"
    MICROSOFT_TEAMS = "microsoft_teams"
    HUBSPOT = "hubspot"
    SALESFORCE = "salesforce"
    FOLLOWUPBOSS = "followupboss"
    NOTION = "notion"


class SyncMode(str, Enum):
    PULL = "pull"
    WEBHOOK = "webhook"
    HYBRID = "hybrid"


class SyncTrigger(str, Enum):
    SCHEDULED = "scheduled"
    MANUAL = "manual"
    WEBHOOK = "webhook"


class SyncRunStatus(str, Enum):
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    PARTIAL = "partial"


class ConnectorCredentials(BaseModel):
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    expires_at: Optional[datetime] = None
    token_type: str = "Bearer"
    scopes: List[str] = Field(default_factory=list)
    extra: Dict[str, Any] = Field(default_factory=dict)

    def is_expired(self, buffer_seconds: int = 0) -> bool:
        if self.expires_at is None:
            return False
        threshold = self.expires_at - timedelta(seconds=buffer_seconds)
        return datetime.utcnow() >= threshold


class IngestEventV1(BaseModel):
    """Normalized activity from any workspace connector."""

    provider: str
    external_id: str
    event_type: str
    occurred_at: Optional[datetime] = None
    actor_email: Optional[str] = None
    snippet: Optional[str] = None
    payload: Dict[str, Any] = Field(default_factory=dict)


class StructuredIngestPayloadV1(BaseModel):
    """Clean structured payload queued for multi-agent LangGraph analysis."""

    schema_version: Literal["v1"] = "v1"
    provider: str
    external_id: str
    event_type: str
    source_app: str
    occurred_at: Optional[datetime] = None
    actor: Optional[str] = None
    title: Optional[str] = None
    summary: Optional[str] = None
    content: Dict[str, Any] = Field(default_factory=dict)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class SyncRunV1(BaseModel):
    connection_id: str
    organization_id: str
    trigger: SyncTrigger = SyncTrigger.SCHEDULED
    mode: SyncMode = SyncMode.PULL
    status: SyncRunStatus = SyncRunStatus.RUNNING
    events_ingested: int = 0
    cursor_before: Dict[str, Any] = Field(default_factory=dict)
    cursor_after: Dict[str, Any] = Field(default_factory=dict)
    error_message: Optional[str] = None


class DocumentChunkV1(BaseModel):
    external_file_id: str
    chunk_index: int
    content_text: str
    content_hash: str
    metadata: Dict[str, Any] = Field(default_factory=dict)


class McpToolDefinitionV1(BaseModel):
    tool_id: str
    connector_provider: str
    mcp_server_id: str
    display_name: str
    description: Optional[str] = None
    input_schema: Dict[str, Any] = Field(default_factory=dict)


MemoryKind = Literal["short", "long"]
