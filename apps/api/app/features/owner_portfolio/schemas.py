from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class DealershipOut(BaseModel):
    id: UUID
    name: str
    brand: Optional[str] = None
    location_name: Optional[str] = None
    location_city: Optional[str] = None
    location_region: Optional[str] = None
    contact_name: Optional[str] = None
    contact_email: Optional[str] = None
    kind: str = "dealership"
    is_active: bool = False


class CreateDealershipIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    brand: Optional[str] = Field(default=None, max_length=80)
    location_city: Optional[str] = Field(default=None, max_length=120)
    location_region: Optional[str] = Field(default=None, max_length=120)
    location_name: Optional[str] = Field(default=None, max_length=255)


class SelectDealershipIn(BaseModel):
    unit_id: UUID


class MacroHealthOut(BaseModel):
    onboarding_velocity_by_brand: dict[str, float]
    network_compliance_pct: float
    active_onboardees: int


class StoreRowOut(BaseModel):
    dealership_id: UUID
    dealership_name: str
    brand: str
    active_new_hires: int
    avg_onboarding_days: Optional[float]
    module_completion_pct: float
    avg_quiz_score: Optional[float]
    high_risk_dropoffs: int
    risk: str
    lead_to_sale_pct: Optional[float] = None
    csi_score: Optional[float] = None
    dna_completion_pct: Optional[float] = None


class BottleneckOut(BaseModel):
    module_title: str
    slowest_store: str
    extra_days_vs_peers: float
    message: str


class CorrelationOut(BaseModel):
    store: str
    onboarding_days: Optional[float]
    quiz_score: Optional[float]
    lead_to_sale_pct: Optional[float]
    csi_score: Optional[float]


class FallbackAnalyticsOut(BaseModel):
    video_stores_completion_pct: float
    fallback_stores_completion_pct: float
    note: str


class ManagerLagOut(BaseModel):
    dealership_name: str
    pending_reviews: int
    oldest_pending_hours: Optional[float]
    lag_label: str


class AnnouncementIn(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(min_length=2, max_length=4000)


class AnnouncementOut(BaseModel):
    id: UUID
    title: str
    body: str
    created_at: datetime


class RemindStoresIn(BaseModel):
    below_completion_pct: float = 75.0


# ─── 2029 Fingerprint Pinpointer signals ────────────────────────────────────

class RepReadinessSignalOut(BaseModel):
    """Rote Compliance vs. Operational Readiness per rep/store."""
    store: str
    rep_name: str
    signal_type: str          # "high_risk" | "watch" | "ready"
    quiz_score: Optional[float]
    time_spent_minutes: float
    quiz_attempts: int
    flags: list[str]          # human-readable reasons e.g. ["Fast completion", "Low CRM activity"]
    pinpointer: str           # headline sentence shown in the UI card


class ManagerFrictionSignalOut(BaseModel):
    """Manager Enablement Friction Index per store."""
    store: str
    manager_name: str
    signal_type: str          # "bottleneck" | "watch" | "ok"
    pending_tasks: int
    oldest_pending_hours: Optional[float]
    ramp_delay_days: float    # estimated extra days added to new-hire ramp
    pinpointer: str


class ProductGapSignalOut(BaseModel):
    """Product Line Execution Gap — inventory coverage vs. training completion."""
    store: str
    brand: str
    signal_type: str          # "critical" | "watch" | "aligned"
    inventory_change_pct: float   # synthetic proxy: module_completion delta vs baseline
    training_completion_pct: float
    gap_score: float          # abs(inventory_change_pct - training_completion_pct)
    pinpointer: str


class FingerprintOut(BaseModel):
    rep_readiness: list[RepReadinessSignalOut]
    manager_friction: list[ManagerFrictionSignalOut]
    product_gaps: list[ProductGapSignalOut]


class OwnerDashboardOut(BaseModel):
    group_name: str
    active_unit_id: Optional[UUID]
    dealerships: list[DealershipOut]
    macro: MacroHealthOut
    stores: list[StoreRowOut]
    bottlenecks: list[BottleneckOut]
    correlations: list[CorrelationOut]
    fallback: FallbackAnalyticsOut
    manager_lag: list[ManagerLagOut]
    announcements: list[AnnouncementOut] = Field(default_factory=list)
    fingerprints: FingerprintOut = Field(
        default_factory=lambda: FingerprintOut(
            rep_readiness=[],
            manager_friction=[],
            product_gaps=[],
        )
    )


# ─── Portfolio Overview (owner landing) ─────────────────────────────────────


class StoreSnapshotOut(BaseModel):
    dealership_id: UUID
    dealership_name: str
    brand: str
    region: str
    city: Optional[str] = None
    store_type: Optional[str] = None
    health_score: int
    health_band: str  # red | yellow | green
    trend_7d: int  # signed delta vs ~7 days ago
    revenue_mtd: float
    revenue_target: float
    revenue_vs_target_pct: float
    flagged_reps: int
    risk: str
    module_completion_pct: float
    manager_name: Optional[str] = None
    dna_days_ago: Optional[int] = None
    data_insufficient: bool = False
    days_until_ready: Optional[int] = None
    is_new: bool = False


class PortfolioRiskOut(BaseModel):
    id: str
    dealership_id: UUID
    store_name: str
    risk_type: str
    impact_usd: float
    root_cause: str
    primary_action: str  # Message Manager | View Detail | Approve Fix
    status: str = "open"  # open | resolved
    dismissed_at: Optional[datetime] = None
    detected_at: Optional[datetime] = None
    timeline_note: Optional[str] = None
    resolution_note: Optional[str] = None
    days_to_resolution: Optional[int] = None


class PortfolioTrendPointOut(BaseModel):
    date: str
    revenue: float
    revenue_target: float
    readiness: float
    readiness_min: Optional[float] = None
    readiness_max: Optional[float] = None
    turnover_rate: float


class PortfolioAnnotationOut(BaseModel):
    date: str
    label: str
    kind: str = "event"
    description: Optional[str] = None


class PortfolioInsightOut(BaseModel):
    text: str


class PortfolioTrendsOut(BaseModel):
    range: str = "90d"
    compare_yoy: bool = False
    series: list[PortfolioTrendPointOut] = Field(default_factory=list)
    prior_year_series: list[PortfolioTrendPointOut] = Field(default_factory=list)
    annotations: list[PortfolioAnnotationOut] = Field(default_factory=list)
    peer_turnover_benchmark: float = 12.0
    insights: list[PortfolioInsightOut] = Field(default_factory=list)


class PortfolioOverviewOut(BaseModel):
    group_name: str
    as_of: datetime
    on_fire_count: int = 0
    watch_count: int = 0
    healthy_count: int = 0
    revenue_vs_target_pct: float = 0
    open_risk_impact_usd: float = 0
    resolved_last_week: int = 0
    stores: list[StoreSnapshotOut] = Field(default_factory=list)
    risks: list[PortfolioRiskOut] = Field(default_factory=list)
    trends: PortfolioTrendsOut = Field(default_factory=PortfolioTrendsOut)
    regions: list[str] = Field(default_factory=list)
    store_types: list[str] = Field(default_factory=list)


class DismissRiskIn(BaseModel):
    risk_id: str = Field(min_length=3, max_length=120)


class MessageManagerIn(BaseModel):
    dealership_id: UUID
    risk_id: Optional[str] = None
    note: Optional[str] = Field(default=None, max_length=500)


# ─── Store Report Card (owner drill-down) ───────────────────────────────────


class StorePersonOut(BaseModel):
    id: UUID
    full_name: Optional[str] = None
    email: str
    role: str
    training_status: Optional[str] = None  # enrolled | in_progress | completed | none


class StoreTraineeOut(BaseModel):
    name: str
    email: Optional[str] = None
    status: str
    modules_done: int = 0
    modules_total: int = 0
    progress_pct: float = 0
    days_in_ramp: Optional[int] = None


class StoreReportOut(BaseModel):
    dealership_id: UUID
    dealership_name: str
    brand: str
    region: str
    city: Optional[str] = None
    health_score: int
    health_band: str
    trend_7d: int = 0
    manager: Optional[StorePersonOut] = None
    team: list[StorePersonOut] = Field(default_factory=list)
    headcount: int = 0
    admins_count: int = 0
    reps_count: int = 0
    new_hires_active: int = 0
    people_in_training: int = 0
    people_completed: int = 0
    module_completion_pct: float = 0
    avg_quiz_score: Optional[float] = None
    avg_onboarding_days: Optional[float] = None
    flagged_reps: int = 0
    revenue_mtd: float = 0
    revenue_target: float = 0
    revenue_vs_target_pct: float = 0
    estimated_gross_profit_mtd: float = 0
    cost_of_open_risk_usd: float = 0
    deals_closed_mtd: int = 0
    lead_to_sale_pct: Optional[float] = None
    csi_score: Optional[float] = None
    dna_completion_pct: Optional[float] = None
    dna_days_ago: Optional[int] = None
    open_risks: list[PortfolioRiskOut] = Field(default_factory=list)
    trainees: list[StoreTraineeOut] = Field(default_factory=list)
    analysis: list[str] = Field(default_factory=list)
    as_of: datetime


# ─── Agent Briefing ─────────────────────────────────────────────────────────


class SupportingMetricOut(BaseModel):
    type: str  # number | sparkline | percentage
    label: str
    value: float
    format: str = "int"  # int | pct | usd
    sparkline: Optional[list[float]] = None


class SuggestedActionOut(BaseModel):
    label: str
    action_type: str


class BriefingEntryOut(BaseModel):
    id: str
    store_id: UUID
    store_name: str
    topic_category: str
    severity: int = 1
    headline: str
    detail_line: str
    supporting_metric: SupportingMetricOut
    trigger_explanation: str
    timestamp: datetime
    read_status: str = "unread"
    snooze_until: Optional[datetime] = None
    is_snoozed: bool = False
    owner_action: Optional[str] = None
    suggested_actions: list[SuggestedActionOut] = Field(default_factory=list)
    source_object_ref: dict = Field(default_factory=dict)
    alert_type: Optional[str] = None


class DigestGroupOut(BaseModel):
    label: str
    entries: list[BriefingEntryOut] = Field(default_factory=list)


class PositiveHighlightOut(BaseModel):
    store_name: str
    text: str


class DigestFeedOut(BaseModel):
    unread_count: int = 0
    entries: list[BriefingEntryOut] = Field(default_factory=list)
    groups: list[DigestGroupOut] = Field(default_factory=list)
    positive_highlight: Optional[PositiveHighlightOut] = None


class ImpactEstimateOut(BaseModel):
    metric: str
    projected_value: float
    timeframe: str
    label: str


class ContentDiffOut(BaseModel):
    before: str
    after: str


class ActionItemOut(BaseModel):
    id: str
    store_id: UUID
    store_name: str
    request_type: str
    headline: str
    reason_line: str
    diff: Optional[ContentDiffOut] = None
    preview_data: dict = Field(default_factory=dict)
    impact_estimate: Optional[ImpactEstimateOut] = None
    status: str = "pending"
    expires_at: Optional[datetime] = None
    is_bulk_approvable: bool = False
    impact_score: float = 0
    decided_by: Optional[str] = None
    decided_at: Optional[datetime] = None
    outcome_after_decision: Optional[str] = None
    alert_type: Optional[str] = None


class ActionQueueOut(BaseModel):
    pending: list[ActionItemOut] = Field(default_factory=list)
    recently_decided: list[ActionItemOut] = Field(default_factory=list)


class AlertTimelinePointOut(BaseModel):
    stage: str
    date: datetime
    label: str


class AlertHistoryDetailOut(BaseModel):
    headline: Optional[str] = None
    detail_line: Optional[str] = None
    trigger_explanation: Optional[str] = None
    supporting_metric: Optional[SupportingMetricOut] = None
    source_object_ref: Optional[dict] = None
    impact_estimate: Optional[ImpactEstimateOut] = None


class AlertHistoryRecordOut(BaseModel):
    id: str
    date: datetime
    store_id: UUID
    store_name: Optional[str] = None
    alert_type: str
    owner_action_taken: str
    outcome: str
    days_open: int
    resolved_at: Optional[datetime] = None
    recurred_from_id: Optional[str] = None
    timeline: list[AlertTimelinePointOut] = Field(default_factory=list)
    detail: Optional[AlertHistoryDetailOut] = None


class AlertsHistorySummaryOut(BaseModel):
    resolution_rate_within_window: float = 0
    avg_days_to_resolution: float = 0
    recurrence_rate: float = 0
    resolved_count: int = 0
    total_count: int = 0
    within_days: int = 14
    headline: str = ""
    recurrence_headline: str = ""


class AlertsHistoryOut(BaseModel):
    summary: AlertsHistorySummaryOut = Field(default_factory=AlertsHistorySummaryOut)
    records: list[AlertHistoryRecordOut] = Field(default_factory=list)


class BriefingStoreOut(BaseModel):
    id: UUID
    name: str
    brand: Optional[str] = None
    region: Optional[str] = None
    city: Optional[str] = None


class AgentBriefingOut(BaseModel):
    group_name: str
    as_of: datetime
    unread_count: int = 0
    pending_approvals_count: int = 0
    stores: list[BriefingStoreOut] = Field(default_factory=list)
    digest: DigestFeedOut = Field(default_factory=DigestFeedOut)
    actions: ActionQueueOut = Field(default_factory=ActionQueueOut)
    alerts_history: AlertsHistoryOut = Field(default_factory=AlertsHistoryOut)
    bulk_approved_count: Optional[int] = None


class BriefingUnreadOut(BaseModel):
    count: int = 0
    pending_approvals: int = 0


class DigestActIn(BaseModel):
    action: str = Field(
        description="mark_read | snooze | mark_reviewed | dismiss | primary"
    )
    note: Optional[str] = Field(default=None, max_length=500)


class ActionDecideIn(BaseModel):
    decision: str = Field(description="approved | declined")
    note: Optional[str] = Field(default=None, max_length=500)


class BulkApproveIn(BaseModel):
    action_ids: list[str] = Field(min_length=1, max_length=50)
