"""DTOs for workplace ingestion APIs."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class WorkplaceProviderItem(BaseModel):
    id: str
    name: str
    oauth_supported: bool = True
    configured: bool = False


class WorkplaceProvidersResponse(BaseModel):
    providers: List[WorkplaceProviderItem]


class WorkplaceConnectionResponse(BaseModel):
    id: UUID
    organization_id: UUID
    provider: str
    status: str
    scopes: List[str] = Field(default_factory=list)
    config_json: Dict[str, Any] = Field(default_factory=dict)
    cursor_json: Dict[str, Any] = Field(default_factory=dict)
    last_sync_at: Optional[datetime] = None
    last_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class WorkplaceConnectionListResponse(BaseModel):
    connections: List[WorkplaceConnectionResponse]


class WorkplaceOAuthURLResponse(BaseModel):
    url: str
    state: str


class WorkplaceConnectionConfigUpdateRequest(BaseModel):
    allowlisted_channels: Optional[List[str]] = None
    allowlisted_labels: Optional[List[str]] = None
    allowlisted_mail_folders: Optional[List[str]] = None
    allowlisted_team_channels: Optional[List[str]] = None
    sync_frequency_minutes: Optional[int] = 30


class WorkplaceSyncRequest(BaseModel):
    mode: str = "manual"  # manual, backfill, incremental
    days: int = 30


class MessageResponse(BaseModel):
    message: str


class WorkplaceIngestionJobResponse(BaseModel):
    id: UUID
    organization_id: UUID
    connection_id: UUID
    status: str
    mode: str
    window_start: Optional[datetime] = None
    window_end: Optional[datetime] = None
    events_created: int
    events_updated: int
    retries_count: int
    error_detail: Optional[str] = None
    intelligence_job_enqueued: bool
    created_at: datetime
    updated_at: datetime


class WorkplaceEventResponse(BaseModel):
    id: UUID
    organization_id: UUID
    connection_id: UUID
    provider: str
    external_id: str
    thread_id: Optional[str] = None
    channel_id: Optional[str] = None
    channel_name: Optional[str] = None
    author_external_id: Optional[str] = None
    author_email: Optional[str] = None
    author_display_name: Optional[str] = None
    event_type: str
    occurred_at: datetime
    body_text: Optional[str] = None
    body_redacted: Optional[str] = None
    """Agent-safe primary text (redacted by default)."""
    content: Optional[str] = None
    metadata_json: Dict[str, Any] = Field(default_factory=dict)
    ingested_at: datetime


class WorkplaceEventListResponse(BaseModel):
    events: List[WorkplaceEventResponse]
    total: int


class WorkplaceDiscoveryItem(BaseModel):
    id: str
    name: str
    meta: Optional[str] = None


class WorkplaceDiscoveryResponse(BaseModel):
    provider: str
    items: List[WorkplaceDiscoveryItem] = Field(default_factory=list)


class WorkplaceContextPackMetadata(BaseModel):
    window_start: Optional[str] = None
    window_end: Optional[str] = None
    event_count: int = 0
    content_policy: str = "redacted_only"


class WorkplaceContextPackEventItem(BaseModel):
    event_id: str
    provider: str
    channel_name: str
    author_id: str
    body_redacted: str
    occurred_at: Optional[str] = None
    thread_id: Optional[str] = None


class WorkplaceContextPackAgentResponse(BaseModel):
    """Canonical agent/MCP context-pack contract."""

    org_id: str
    metadata: WorkplaceContextPackMetadata
    events: List[WorkplaceContextPackEventItem] = Field(default_factory=list)


class WorkplaceContextPackResponse(BaseModel):
    """Legacy admin API shape (prefer WorkplaceContextPackAgentResponse for agents)."""

    schema_version: str = "1.0"
    organization_id: UUID
    window_start: Optional[datetime] = None
    window_end: Optional[datetime] = None
    events: List[WorkplaceEventResponse]
    count: int
    content_policy: str = "redacted_only"


class IntelligenceResumeRequest(BaseModel):
    admin_decision: str = Field(description="approved | rejected | modify")
    modified_curriculum_drafts: Optional[List[Dict[str, Any]]] = None


class IntelligenceResumeResponse(BaseModel):
    thread_id: str
    status: str
    final_state: Dict[str, Any] = Field(default_factory=dict)


class WorkplaceIntelligenceRunResponse(BaseModel):
    id: UUID
    organization_id: UUID
    ingestion_job_id: Optional[UUID] = None
    status: str
    summary_signals: Dict[str, Any] = Field(default_factory=dict)
    coaching_patterns: Dict[str, Any] = Field(default_factory=dict)
    error_log: Optional[str] = None
    time_window_start: Optional[datetime] = None
    time_window_end: Optional[datetime] = None
    langgraph_thread_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class WorkplaceIntelligenceRunListResponse(BaseModel):
    total: int
    runs: List[WorkplaceIntelligenceRunResponse] = Field(default_factory=list)


class WorkplaceOrgContextResponse(BaseModel):
    organization_id: UUID
    company_dna_summary: str
    coaching_insights: Dict[str, Any] = Field(default_factory=dict)

