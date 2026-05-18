"""
CRM Feature DTOs (Data Transfer Objects)

Request and response models for CRM API endpoints.
"""

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from .providers.base import AuthType, CRMProviderInfo

# ============================================================================
# Enums
# ============================================================================


class ConnectionStatus(str, Enum):
    """CRM connection status."""

    DISCONNECTED = "disconnected"
    CONNECTED = "connected"
    ERROR = "error"
    SYNCING = "syncing"


class SyncStatus(str, Enum):
    """Sync operation status."""

    SUCCESS = "success"
    PARTIAL = "partial"
    FAILED = "failed"


# ============================================================================
# Connection DTOs
# ============================================================================


class CRMConnectionResponse(BaseModel):
    """Response model for a CRM connection."""

    id: str
    organization_id: str
    provider: str
    status: ConnectionStatus
    last_sync_at: Optional[datetime] = None
    last_sync_status: Optional[SyncStatus] = None
    last_sync_leads_count: int = 0
    last_sync_error: Optional[str] = None
    auto_sync_enabled: bool = False
    sync_frequency: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class CRMPreviewContactSample(BaseModel):
    """Sample contact row for CRM preview UI."""

    name: str
    company: Optional[str] = None
    email: Optional[str] = None
    job_title: Optional[str] = None


class CRMPreviewResponse(BaseModel):
    """Preview of CRM data available after connect."""

    provider: str
    contacts_sample: List[CRMPreviewContactSample] = Field(default_factory=list)
    contacts_total_estimate: int = 0
    lost_deals_count: int = 0
    objection_previews: List[str] = Field(default_factory=list)
    supports_objection_sync: bool = False


class CrmEnrichmentStartRequest(BaseModel):
    timeline_days: int = Field(90, ge=30, le=180)


class CrmEnrichmentStatusResponse(BaseModel):
    status: str = "not_started"
    timeline_days: int = 90
    deals_analyzed: int = 0
    objections_found: int = 0
    win_rate: float = 0.0
    updated_at: Optional[str] = None
    error: Optional[str] = None


class CRMConnectionListResponse(BaseModel):
    """Response model for listing connections."""

    connections: List[CRMConnectionResponse]


class CRMProvidersResponse(BaseModel):
    """Response model for listing available providers."""

    providers: List[CRMProviderInfo]


# ============================================================================
# OAuth DTOs
# ============================================================================


class OAuthURLResponse(BaseModel):
    """Response containing OAuth authorization URL."""

    url: str
    state: str  # For CSRF validation on callback


class OAuthCallbackRequest(BaseModel):
    """Request model for OAuth callback."""

    code: str
    state: str


# ============================================================================
# API Key Connect DTOs
# ============================================================================


class APIKeyConnectRequest(BaseModel):
    """Request model for API key connection (Follow Up Boss)."""

    api_key: str


class IntegrationRequestCreate(BaseModel):
    """User-submitted request for a new CRM integration."""

    model_config = ConfigDict(str_strip_whitespace=True, populate_by_name=True)

    name: str = Field(..., min_length=1, max_length=200, description="CRM product name")
    website: Optional[str] = Field(None, max_length=500)
    use_case: Optional[str] = Field(None, max_length=5000, alias="useCase")


# ============================================================================
# Sync DTOs
# ============================================================================


class SyncProgressEvent(BaseModel):
    """SSE event for sync progress."""

    type: str  # 'start', 'progress', 'contact', 'complete', 'error'
    message: Optional[str] = None
    contacts_fetched: int = 0
    contacts_total: Optional[int] = None
    contacts_created: int = 0
    contacts_updated: int = 0
    contacts_skipped: int = 0
    current_page: int = 0
    total_pages: Optional[int] = None


class SyncStatusResponse(BaseModel):
    """Response for sync status endpoint."""

    status: ConnectionStatus
    last_sync_at: Optional[datetime] = None
    last_sync_status: Optional[SyncStatus] = None
    last_sync_leads_count: int = 0
    last_sync_error: Optional[str] = None
    is_syncing: bool = False


class SyncTriggerResponse(BaseModel):
    """Response when triggering a sync."""

    message: str
    status: str


# ============================================================================
# Generic DTOs
# ============================================================================


class MessageResponse(BaseModel):
    """Generic message response."""

    message: str


class ErrorResponse(BaseModel):
    """Error response."""

    error: str
    detail: Optional[str] = None
