from __future__ import annotations

from datetime import date, datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

QuotaStatus = Literal["healthy", "warning", "overage", "unlimited"]
AnomalySeverity = Literal["watch", "high", "critical"]
WorkflowKey = Literal[
    "dna_enrich",
    "module_generation",
    "sales_ramp",
    "course_conversation",
    "session_analysis",
    "coaching",
    "lead_research",
    "telephony",
]


class WorkflowSpendOut(BaseModel):
    workflow: WorkflowKey
    label: str
    event_count: int = 0
    token_count: int = 0
    cost_cents: int = 0
    cost_usd: float = 0
    pct_of_total: int = 0


class DailySpendPointOut(BaseModel):
    date: date
    cost_cents: int = 0
    cost_usd: float = 0
    token_count: int = 0
    event_count: int = 0


class QuotaStatusOut(BaseModel):
    plan_type: str = "free"
    quota_cents: int = 0
    used_cents: int = 0
    used_pct: int = 0
    remaining_cents: int = 0
    status: QuotaStatus = "healthy"
    overage_cents: int = 0
    warning_threshold_pct: int = 80


class CostAnomalyOut(BaseModel):
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    workflow: Optional[WorkflowKey] = None
    workflow_label: Optional[str] = None
    severity: AnomalySeverity
    label: str
    message: str
    current_cost_cents: int = 0
    baseline_cost_cents: int = 0
    spike_pct: int = 0
    detected_at: datetime


class OrgMeteringOut(BaseModel):
    organization_id: UUID
    organization_name: str
    industry: Optional[str] = None
    plan_type: str = "free"
    total_cost_cents: int = 0
    total_cost_usd: float = 0
    mtd_cost_cents: int = 0
    mtd_cost_usd: float = 0
    token_count: int = 0
    event_count: int = 0
    top_workflow: Optional[WorkflowKey] = None
    top_workflow_label: Optional[str] = None
    workflows: List[WorkflowSpendOut] = Field(default_factory=list)
    quota: QuotaStatusOut
    anomaly_count: int = 0


class OrgMeteringListResponse(BaseModel):
    items: List[OrgMeteringOut]
    total: int
    page: int
    limit: int


class MeteringOverviewOut(BaseModel):
    total_cost_cents: int = 0
    total_cost_usd: float = 0
    mtd_cost_cents: int = 0
    mtd_cost_usd: float = 0
    total_tokens: int = 0
    total_events: int = 0
    org_count: int = 0
    orgs_with_usage: int = 0
    orgs_in_overage: int = 0
    orgs_near_quota: int = 0
    active_anomalies: int = 0
    top_spending_org: Optional[str] = None
    top_spending_org_cost_usd: float = 0
    avg_cost_per_org_usd: float = 0


class WorkflowBreakdownResponse(BaseModel):
    items: List[WorkflowSpendOut]
    total_cost_cents: int = 0
    total_cost_usd: float = 0


class TimeSeriesResponse(BaseModel):
    points: List[DailySpendPointOut]
    total_cost_cents: int = 0
    total_cost_usd: float = 0
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None


class AnomaliesResponse(BaseModel):
    items: List[CostAnomalyOut]
    total: int


class TopOrgSpendOut(BaseModel):
    organization_id: UUID
    organization_name: str
    cost_cents: int = 0
    cost_usd: float = 0
    event_count: int = 0
    token_count: int = 0


class ApiSourceOut(BaseModel):
    workflow: WorkflowKey
    label: str
    description: str
    provider: str
    source_tables: List[str] = Field(default_factory=list)
    cost_model: str
    rate_cents_per_1k: int = 0
    event_count: int = 0
    token_count: int = 0
    measured_token_count: int = 0
    fixed_cost_cents: int = 0
    variable_cost_cents: int = 0
    cost_cents: int = 0
    cost_usd: float = 0
    pct_of_total: int = 0
    top_orgs: List[TopOrgSpendOut] = Field(default_factory=list)
    active: bool = False


class CostBreakdownResponse(BaseModel):
    items: List[ApiSourceOut]
    total_cost_cents: int = 0
    total_cost_usd: float = 0
    total_events: int = 0
    total_tokens: int = 0
    period_days: int = 90


class WorkflowDailyPointOut(BaseModel):
    date: date
    cost_cents: int = 0
    cost_usd: float = 0
    event_count: int = 0
    token_count: int = 0
    workflows: Dict[str, float] = Field(default_factory=dict)


class WorkflowTimeSeriesResponse(BaseModel):
    points: List[WorkflowDailyPointOut]
    workflows: List[WorkflowSpendOut]
    workflow_keys: List[WorkflowKey]
    total_cost_cents: int = 0
    total_cost_usd: float = 0
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None


class OrgMeteringDetailOut(OrgMeteringOut):
    daily_spend: List[DailySpendPointOut] = Field(default_factory=list)
    anomalies: List[CostAnomalyOut] = Field(default_factory=list)
