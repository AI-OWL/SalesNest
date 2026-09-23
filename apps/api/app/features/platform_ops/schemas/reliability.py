from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

ComponentStatus = Literal["healthy", "degraded", "down", "unknown"]
AuditCategory = Literal["impersonation", "retry", "export", "role_change", "critical", "general"]
ErrorRouteKind = Literal["workflow", "integration", "email", "audit"]
TraceEventSource = Literal[
    "module_job", "audit_log", "email_delivery", "support_request", "crm_connection"
]


class HealthComponentOut(BaseModel):
    component: str
    status: ComponentStatus
    message: str
    metric_label: Optional[str] = None
    metric_value: Optional[str] = None
    checked_at: datetime


class HealthConsoleOut(BaseModel):
    components: List[HealthComponentOut]
    overall_status: ComponentStatus


class ReliabilityOverviewOut(BaseModel):
    overall_status: ComponentStatus
    open_incidents: int
    failed_jobs_24h: int
    integration_errors: int
    critical_audit_7d: int
    disabled_flags: int
    db_latency_ms: int


class ErrorRouteTrendPoint(BaseModel):
    bucket_date: str
    error_count: int


class ErrorRouteOut(BaseModel):
    route_key: str
    route_label: str
    route_kind: ErrorRouteKind
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    errors_24h: int
    errors_7d: int
    last_error_at: Optional[datetime] = None
    last_error_message: Optional[str] = None
    trend: List[ErrorRouteTrendPoint] = Field(default_factory=list)


class ErrorDiagnosticsOut(BaseModel):
    items: List[ErrorRouteOut]
    total: int


class TraceEventOut(BaseModel):
    source: TraceEventSource
    event_id: str
    title: str
    status: Optional[str] = None
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    message: Optional[str] = None
    occurred_at: datetime
    metadata: dict = Field(default_factory=dict)


class TraceSummaryOut(BaseModel):
    correlation_id: str
    event_count: int
    first_seen_at: datetime
    last_seen_at: datetime
    organization_name: Optional[str] = None
    preview: str


class TraceSearchOut(BaseModel):
    items: List[TraceSummaryOut]
    total: int


class TraceDetailOut(BaseModel):
    correlation_id: str
    events: List[TraceEventOut]


class AuditLogOut(BaseModel):
    id: UUID
    action: str
    category: AuditCategory
    actor_profile_id: Optional[UUID] = None
    actor_name: Optional[str] = None
    target_id: Optional[UUID] = None
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    ip_address: Optional[str] = None
    metadata: dict = Field(default_factory=dict)
    details: dict = Field(default_factory=dict)
    created_at: datetime


class AuditLogListResponse(BaseModel):
    items: List[AuditLogOut]
    total: int
    page: int
    limit: int


class FeatureFlagOut(BaseModel):
    id: Optional[UUID] = None
    flag_key: str
    label: str
    description: Optional[str] = None
    scope: Literal["global", "organization"] = "global"
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    enabled: bool = True
    updated_at: Optional[datetime] = None


class FeatureFlagListResponse(BaseModel):
    items: List[FeatureFlagOut]


class FeatureFlagToggleIn(BaseModel):
    enabled: bool
    organization_id: Optional[UUID] = None


class FeatureFlagToggleOut(BaseModel):
    flag: FeatureFlagOut
