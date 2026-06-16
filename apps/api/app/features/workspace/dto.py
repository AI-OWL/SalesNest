from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class WorkspaceProviderInfo(BaseModel):
    id: str
    name: str
    auth_type: str = "oauth2"
    description: str
    sync_modes: List[str] = Field(default_factory=lambda: ["pull", "webhook", "hybrid"])
    logo_url: Optional[str] = None


class WorkspaceProvidersResponse(BaseModel):
    providers: List[WorkspaceProviderInfo]


class OAuthURLResponse(BaseModel):
    url: str
    state: str


class OAuthCallbackRequest(BaseModel):
    code: str
    state: str


class WorkspaceConnectionResponse(BaseModel):
    id: UUID
    organization_id: UUID
    provider: str
    connection_kind: str
    status: str
    watch_enabled: bool
    sync_mode: str
    mcp_server_id: Optional[str] = None
    last_sync_at: Optional[datetime] = None
    last_sync_status: Optional[str] = None
    last_sync_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class WorkspaceConnectionListResponse(BaseModel):
    connections: List[WorkspaceConnectionResponse]


class UpdateWorkspaceConnectionRequest(BaseModel):
    watch_enabled: Optional[bool] = None
    sync_mode: Optional[str] = None


class WorkspaceSyncRunResponse(BaseModel):
    id: UUID
    connection_id: UUID
    status: str
    mode: str
    trigger: str
    events_ingested: int
    started_at: datetime
    finished_at: Optional[datetime] = None
    error_message: Optional[str] = None


class WorkspaceIngestEventItem(BaseModel):
    id: str
    provider: str
    event_type: str
    occurred_at: Optional[datetime] = None
    actor_email: Optional[str] = None
    snippet: Optional[str] = None
    channel_name: Optional[str] = None


class WorkspaceSyncResultResponse(BaseModel):
    sync_run: Optional[WorkspaceSyncRunResponse] = None
    events: List[WorkspaceIngestEventItem] = Field(default_factory=list)


class McpToolRegistryItem(BaseModel):
    id: UUID
    tool_id: str
    connector_provider: str
    mcp_server_id: str
    display_name: str
    description: Optional[str] = None
    enabled: bool
    visibility_roles: List[str]


class McpToolRegistryListResponse(BaseModel):
    tools: List[McpToolRegistryItem]


class ApiKeyConnectRequest(BaseModel):
    api_key: str


class UpdateMcpToolRequest(BaseModel):
    enabled: Optional[bool] = None
    visibility_roles: Optional[List[str]] = None


class TeamMemberProviderStatus(BaseModel):
    status: str
    last_sync_at: Optional[str] = None
    label: str


class TeamMemberConnectionStatus(BaseModel):
    profile_id: str
    full_name: str
    email: str
    role: str
    providers: Dict[str, TeamMemberProviderStatus]
    connected_count: int
    missing_count: int
    missing_providers: List[str]
    is_fully_connected: bool
    connection_bucket: str


class TeamConnectionStatusSummary(BaseModel):
    total_reps: int
    fully_connected: int
    partial: int
    none_connected: int
    required_count: int


class TeamConnectionStatusResponse(BaseModel):
    required_providers: List[str]
    required_provider_labels: List[str]
    members: List[TeamMemberConnectionStatus]
    summary: TeamConnectionStatusSummary


class RepWorkspaceConnectDraftResponse(BaseModel):
    profile_id: str
    rep_name: str
    rep_email: str
    missing_providers: List[str]
    missing_provider_labels: List[str]
    title: str
    body: str
    action_url: str
    action_label: str


class RepWorkspaceConnectNotifyRequest(BaseModel):
    title: Optional[str] = None
    body: Optional[str] = None
