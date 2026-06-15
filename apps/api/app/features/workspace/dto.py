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
