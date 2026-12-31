"""Pydantic schemas for the unified integrations API."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

IntegrationStatus = Literal["not_connected", "connected", "syncing", "disconnected", "error"]


class IntegrationKpisOut(BaseModel):
    available: int
    connected: int
    syncing_issues: int
    deals_and_calls_synced: int


class IntegrationItemOut(BaseModel):
    provider: str
    name: str
    description: str
    category: str
    auth_scope: str
    auth_type: str
    capabilities: list[str] = Field(default_factory=list)
    status: IntegrationStatus
    live: bool
    last_synced_at: Optional[datetime] = None
    last_health_check_at: Optional[datetime] = None
    error_message: Optional[str] = None
    config_json: dict[str, Any] = Field(default_factory=dict)
    engine: str = "none"
    engine_provider: Optional[str] = None


class IntegrationListOut(BaseModel):
    kpis: IntegrationKpisOut
    items: list[IntegrationItemOut]
    mcp_endpoint: str
    generated_at: datetime


class IntegrationConnectIn(BaseModel):
    api_key: Optional[str] = None
    redirect_uri: Optional[str] = None


class IntegrationConnectOut(BaseModel):
    provider: str
    auth_type: str
    url: Optional[str] = None
    state: Optional[str] = None
    status: IntegrationStatus
    message: Optional[str] = None


class IntegrationSettingsIn(BaseModel):
    writeback_mode: Optional[Literal["needs_review", "auto_sync"]] = None
    slack_channel: Optional[str] = None
    folder_id: Optional[str] = None
    config_json: Optional[dict[str, Any]] = None


class IntegrationEventOut(BaseModel):
    id: UUID
    provider: str
    external_event_id: str
    event_type: str
    status: str
    error_message: Optional[str] = None
    received_at: datetime
    processed_at: Optional[datetime] = None


class IntegrationEventListOut(BaseModel):
    events: list[IntegrationEventOut]


class McpKeyCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    scopes: Literal["read_only", "read_write"] = "read_only"


class McpKeyOut(BaseModel):
    id: UUID
    name: str
    key_prefix: str
    scopes: str
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    created_at: datetime
    plaintext_key: Optional[str] = None


class McpKeyListOut(BaseModel):
    keys: list[McpKeyOut]
    endpoint: str


class IntegrationAuditOut(BaseModel):
    id: UUID
    actor_id: Optional[UUID] = None
    actor_label: Optional[str] = None
    action: str
    provider_or_tool: Optional[str] = None
    status: str
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class IntegrationAuditListOut(BaseModel):
    items: list[IntegrationAuditOut]
