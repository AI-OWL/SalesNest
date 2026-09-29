from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class UsageAllowanceOut(BaseModel):
    used: float
    limit: Optional[float] = None
    remaining: Optional[float] = None


class SeatUsageOut(BaseModel):
    members: int
    pendingInvites: int
    used: int
    limit: int
    remaining: int
    planLimit: int
    workspaceCap: Optional[int] = None


class EnrollmentFunnelOut(BaseModel):
    enrolled: int
    inProgress: int
    completed: int
    graduated: int


class CostTrendPointOut(BaseModel):
    month: str
    label: str
    minutes: float
    sessions: int
    calls: int


class CostRepUsageOut(BaseModel):
    id: str
    name: str
    sessions: int
    minutes: float
    learningMinutes: float
    enrollments: int
    modulesCompleted: int
    quizAttempts: int
    callAttempts: int


class CostCourseUsageOut(BaseModel):
    id: str
    title: str
    status: str
    modules: int
    readyModules: int
    enrollments: int
    completions: int
    completionPct: Optional[int] = None
    createdAt: Optional[datetime] = None


class CostAnalysisOut(BaseModel):
    branchId: Optional[UUID] = None
    branchName: Optional[str] = None
    planType: str
    planLabel: str
    subscriptionStatus: Optional[str] = None
    periodStart: Optional[datetime] = None
    periodEnd: Optional[datetime] = None
    periodLabel: str
    periodSource: str
    assumedMonthlyCost: Optional[float] = None
    pricingConfigured: bool = False
    seats: SeatUsageOut
    minutes: UsageAllowanceOut
    courses: UsageAllowanceOut
    practiceMinutes: float
    callMinutes: float
    learningMinutes: float
    voiceSessions: int
    textSessions: int
    avgSessionMinutes: float
    publishedCourses: int
    draftCourses: int
    archivedCourses: int
    modulesCreated: int
    modulesReady: int
    trainingSessions: int
    activeLearners: int
    enrollments: int
    quizAttempts: int
    callAttempts: int
    funnel: EnrollmentFunnelOut
    trend: list[CostTrendPointOut]
    repUsage: list[CostRepUsageOut]
    courseUsage: list[CostCourseUsageOut]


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
    dna_setup_mode: Optional[str] = None
    dna_assignee_email: Optional[str] = None
    dna_completed_at: Optional[datetime] = None
    dna_complete: bool = False


class CreateDealershipIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    brand: Optional[str] = Field(default=None, max_length=80)
    location_city: Optional[str] = Field(default=None, max_length=120)
    location_region: Optional[str] = Field(default=None, max_length=120)
    location_name: Optional[str] = Field(default=None, max_length=255)


class OwnerStoreAssignmentIn(BaseModel):
    organization_id: Optional[UUID] = None
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    dna_setup_mode: str = Field(default="later")
    manager_email: Optional[str] = None


class OwnerOnboardingCommitIn(BaseModel):
    stores: list[OwnerStoreAssignmentIn] = Field(min_length=1)


class OwnerOnboardingCommitOut(BaseModel):
    stores: list[DealershipOut]
    self_unit_ids: list[UUID]
    onboarding_completed: bool = True


class OwnerAssignStoreDnaIn(BaseModel):
    organization_id: UUID
    dna_setup_mode: str = Field(default="later")
    manager_email: Optional[str] = None


class SelectDealershipIn(BaseModel):
    """Pass ``unit_id`` to select a branch; omit / null to clear (portfolio-wide)."""

    unit_id: Optional[UUID] = None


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
    signal_type: str  # "high_risk" | "watch" | "ready"
    quiz_score: Optional[float]
    time_spent_minutes: float
    quiz_attempts: int
    flags: list[str]  # human-readable reasons e.g. ["Fast completion", "Low CRM activity"]
    pinpointer: str  # headline sentence shown in the UI card


class ManagerFrictionSignalOut(BaseModel):
    """Manager Enablement Friction Index per store."""

    store: str
    manager_name: str
    signal_type: str  # "bottleneck" | "watch" | "ok"
    pending_tasks: int
    oldest_pending_hours: Optional[float]
    ramp_delay_days: float  # estimated extra days added to new-hire ramp
    pinpointer: str


class ProductGapSignalOut(BaseModel):
    """Product Line Execution Gap — inventory coverage vs. training completion."""

    store: str
    brand: str
    signal_type: str  # "critical" | "watch" | "aligned"
    inventory_change_pct: float  # synthetic proxy: module_completion delta vs baseline
    training_completion_pct: float
    gap_score: float  # abs(inventory_change_pct - training_completion_pct)
    pinpointer: str


class FingerprintOut(BaseModel):
    rep_readiness: list[RepReadinessSignalOut]
    manager_friction: list[ManagerFrictionSignalOut]
    product_gaps: list[ProductGapSignalOut]


# ─── People & Readiness (LMS-backed executive views) ─────────────────────────


class ActiveBranchOut(BaseModel):
    id: UUID
    name: str


class RepReadinessRowOut(BaseModel):
    id: str
    name: str
    store: str
    region: str
    tenureDays: int
    band: str  # green | yellow | red
    weakObjectionCategories: list[str]
    pinpointer: str
    quizScore: Optional[float] = None
    source: str = "signal"


class DistributionBucketOut(BaseModel):
    key: str
    label: str
    green: int
    yellow: int
    red: int
    total: int
    greenPct: float
    yellowPct: float
    redPct: float


class BenchKeyRepOut(BaseModel):
    name: str
    role: str


class BenchRoleCoverageOut(BaseModel):
    role: str
    backupCount: float


class BenchStrengthRowOut(BaseModel):
    store: str
    brand: str
    city: str
    state: str
    region: str
    keyReps: list[BenchKeyRepOut]
    keyRepsAtRisk: list[str]
    roleCoverage: list[BenchRoleCoverageOut]
    avgBackupDepth: float
    backupReadyCount: int
    coverageGapDays: int
    exposure: bool
    severity: str  # critical | high | ok
    readinessLabel: str  # None | Marginal | Good
    riskFlag: str  # Red exposure | High risk | Covered


class RampCohortPointOut(BaseModel):
    day: int
    cohortScore: int
    benchmarkScore: int


class RampRepRowOut(BaseModel):
    id: str
    name: str
    store: str
    startDate: str
    cohortMonth: str
    currentModule: int
    totalModules: int
    projectedDaysToCert: int
    actualDaysToCert: Optional[int] = None
    readinessScore: int


class PerformanceTrendPointOut(BaseModel):
    date: str
    readinessScore: int
    performanceScore: int
    quizScore: Optional[int] = None
    callScore: Optional[int] = None
    completionPace: int
    roleplayPassRate: Optional[int] = None


class PerformanceTrendRepOut(BaseModel):
    id: str
    name: str
    store: str
    direction: str  # improving | declining | stable
    change: int
    points: list[PerformanceTrendPointOut]


class TurnoverRiskRowOut(BaseModel):
    id: str
    name: str
    store: str
    riskScore: int
    contributingFactors: list[str]
    suggestedAction: str


class RetentionBandPointOut(BaseModel):
    band: str  # Red | Yellow | Green
    avgTenureDays: int
    sampleSize: int


class ConfidenceCompetenceRowOut(BaseModel):
    id: str
    name: str
    store: str
    confidence: int
    competence: int
    gapSize: int
    flagged: bool


class PeopleReadinessOut(BaseModel):
    groupName: str
    activeBranch: Optional[ActiveBranchOut] = None
    stores: list[str]
    regions: list[str]
    reps: list[RepReadinessRowOut]
    distributionByStore: list[DistributionBucketOut]
    distributionByRegion: list[DistributionBucketOut]
    portfolioMix: dict
    bench: list[BenchStrengthRowOut]
    rampCurve: list[RampCohortPointOut]
    rampReps: list[RampRepRowOut]
    historicalAvgDaysToCert: Optional[int]
    turnover: list[TurnoverRiskRowOut]
    retentionCorrelation: list[RetentionBandPointOut]
    confidenceGap: list[ConfidenceCompetenceRowOut]
    performanceTrends: list[PerformanceTrendRepOut]


# ─── Coaching & Actions (LMS-backed; no invented lift / calendars) ─


class CoachingStoreOut(BaseModel):
    id: str
    name: str


class CoachingManagerOut(BaseModel):
    id: str
    name: str
    store: str
    organizationId: Optional[str] = None


class CoachingFlaggedRepOut(BaseModel):
    id: str
    name: str
    store: str
    issue: str
    coachingPlan: Optional[str] = None
    urgency: str  # high | medium (from signal_type only)
    signalType: str  # high_risk | watch
    impactScore: Optional[int] = None
    suggestedManager: Optional[str] = None
    dueDate: Optional[str] = None
    assigned: bool = False
    quizScore: Optional[float] = None
    flags: list[str] = Field(default_factory=list)
    pinpointer: str = ""


class CoachingManagerEngagementOut(BaseModel):
    id: str
    manager: str
    store: str
    loginFrequencyPerWeek: Optional[float] = None
    coachingSessionsLogged: Optional[int] = None
    dnaEditsMade: Optional[int] = None
    responseHours: Optional[float] = None
    engagementScore: Optional[int] = None
    disengaged: bool = False
    pendingReviews: int = 0
    lagLabel: Optional[str] = None
    frictionSignalType: Optional[str] = None


class CoachingInterventionOut(BaseModel):
    id: str
    store: str
    recommendation: str
    category: str
    flaggedCount: int
    totalReps: Optional[int] = None
    effortHours: Optional[float] = None
    impactLabel: Optional[str] = None
    impactScore: Optional[int] = None
    scheduled: bool = False


class CoachingStoreBaselineOut(BaseModel):
    storeId: str
    storeName: str
    readiness: Optional[int] = None
    headcount: Optional[int] = None
    moduleCompletionPct: Optional[float] = None
    avgQuizScore: Optional[float] = None
    risk: Optional[str] = None


class CoachingActionsOut(BaseModel):
    groupName: str
    stores: list[CoachingStoreOut]
    managers: list[CoachingManagerOut]
    flaggedReps: list[CoachingFlaggedRepOut]
    managerEngagement: list[CoachingManagerEngagementOut]
    interventions: list[CoachingInterventionOut]
    storeBaselines: list[CoachingStoreBaselineOut]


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
    priority_score: int
    root_cause: str
    primary_action: str  # Message Manager | View Detail | Approve Fix
    status: str = "open"  # open | resolved
    dismissed_at: Optional[datetime] = None
    detected_at: Optional[datetime] = None
    timeline_note: Optional[str] = None
    resolution_note: Optional[str] = None
    days_to_resolution: Optional[int] = None
    signal_30d: list[float] = Field(default_factory=list)


class PortfolioTrendPointOut(BaseModel):
    date: str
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
    peer_turnover_benchmark: Optional[float] = None
    insights: list[PortfolioInsightOut] = Field(default_factory=list)


class PortfolioOverviewOut(BaseModel):
    group_name: str
    as_of: datetime
    on_fire_count: int = 0
    watch_count: int = 0
    healthy_count: int = 0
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
    format: str = "int"  # int | pct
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
    # AI harness — confidence + blast-radius friction (app.ai_harness)
    confidence: Optional[dict] = None
    is_low_confidence: bool = False
    requires_elevated_confirmation: bool = False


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
    bulk_skipped_policy_count: Optional[int] = None


class BriefingUnreadOut(BaseModel):
    count: int = 0
    pending_approvals: int = 0


class DigestActIn(BaseModel):
    action: str = Field(description="mark_read | snooze | mark_reviewed | dismiss | primary")
    note: Optional[str] = Field(default=None, max_length=500)


class ActionDecideIn(BaseModel):
    decision: str = Field(description="approved | declined")
    note: Optional[str] = Field(default=None, max_length=500)


class BulkApproveIn(BaseModel):
    action_ids: list[str] = Field(min_length=1, max_length=50)


# ─── Training & Company Information ─────────────────────────────────────────────────


class FreshnessReasonOut(BaseModel):
    type: str  # time_based | signal_based
    detail: str


class DnaStoreCustomizationOut(BaseModel):
    store_id: UUID
    store_name: str
    is_customized: bool = False
    customized_at: Optional[datetime] = None
    customized_by: Optional[str] = None
    behind_master: bool = False
    drift_reason: Optional[str] = None


class DnaCustomizationSummaryOut(BaseModel):
    customized: int = 0
    total: int = 0


class DnaVersionOut(BaseModel):
    version_id: str
    edited_at: datetime
    edited_by: str
    change_summary: str
    content_snapshot: str


class DnaPendingApprovalOut(BaseModel):
    route: str
    href: str
    label: str
    reason: str


class DnaContentItemOut(BaseModel):
    id: str
    category: str
    title: str
    content: str = ""
    freshness_status: str
    freshness_reason: Optional[FreshnessReasonOut] = None
    last_edited_at: Optional[datetime] = None
    last_edited_by: Optional[str] = None
    store_customizations: list[DnaStoreCustomizationOut] = Field(default_factory=list)
    customization_summary: DnaCustomizationSummaryOut = Field(
        default_factory=DnaCustomizationSummaryOut
    )
    version_history: list[DnaVersionOut] = Field(default_factory=list)
    is_gap: bool = False
    modules_referencing: int = 0
    pending_approval: Optional[DnaPendingApprovalOut] = None
    behind_master_count: int = 0


class DnaSummaryOut(BaseModel):
    counts_by_category: dict[str, int] = Field(default_factory=dict)
    freshness_pct: int = 0
    current_count: int = 0
    aging_count: int = 0
    stale_count: int = 0
    gap_count: int = 0
    tracked_count: int = 0
    total_count: int = 0
    headline: str = ""


class DnaTabOut(BaseModel):
    summary: DnaSummaryOut = Field(default_factory=DnaSummaryOut)
    items: list[DnaContentItemOut] = Field(default_factory=list)


class ModuleTagsOut(BaseModel):
    objection_type: Optional[str] = None
    product_line: Optional[str] = None
    onboarding_stage: Optional[str] = None


class ModuleStoreAdoptionOut(BaseModel):
    store_id: UUID
    store_name: str
    is_active: bool = False


class ModuleStorePerformanceOut(BaseModel):
    store_id: UUID
    store_name: str
    completion_rate: float = 0
    quiz_score: float = 0
    roleplay_pass_rate: float = 0
    completions: int = 0
    is_active: bool = False


class HatchModuleOut(BaseModel):
    id: str
    title: str
    tags: ModuleTagsOut = Field(default_factory=ModuleTagsOut)
    content_preview: str = ""
    completion_rate: float = 0
    completion_trend: float = 0
    avg_quiz_score: float = 0
    avg_roleplay_pass_rate: float = 0
    pass_rate_history: list[float] = Field(default_factory=list)
    store_adoption: list[ModuleStoreAdoptionOut] = Field(default_factory=list)
    adoption_count: int = 0
    store_count: int = 0
    store_performance: list[ModuleStorePerformanceOut] = Field(default_factory=list)
    flagged_for_review: bool = False
    flag_reason: Optional[str] = None
    gathering_data: bool = False
    gathering_reason: Optional[str] = None
    unadopted: bool = False
    unadopted_reason: Optional[str] = None
    related_objection_category_id: Optional[str] = None
    related_objection_name: Optional[str] = None
    published_at: datetime
    last_updated_at: datetime
    recently_updated: bool = False
    total_completions: int = 0


class ModulesSummaryOut(BaseModel):
    total_modules: int = 0
    flagged_count: int = 0
    avg_completion_rate: float = 0
    avg_roleplay_pass_rate: float = 0


class ModuleFilterOptionsOut(BaseModel):
    objection_types: list[str] = Field(default_factory=list)
    product_lines: list[str] = Field(default_factory=list)
    onboarding_stages: list[str] = Field(default_factory=list)


class ModulesTabOut(BaseModel):
    summary: ModulesSummaryOut = Field(default_factory=ModulesSummaryOut)
    items: list[HatchModuleOut] = Field(default_factory=list)
    filter_options: ModuleFilterOptionsOut = Field(default_factory=ModuleFilterOptionsOut)


class ObjectionStorePerfOut(BaseModel):
    store_id: UUID
    store_name: str
    pass_rate: Optional[float] = None
    attempt_volume: int = 0
    level: str = "insufficient"
    trend_90d: list[float] = Field(default_factory=list)
    trend_delta: float = 0
    trend_direction: str = "stable"


class WeakRepOut(BaseModel):
    store_id: UUID
    store_name: str
    rep_id: str
    rep_name: str
    pass_rate: float
    attempts: int


class ObjectionCategoryOut(BaseModel):
    id: str
    name: str
    store_performance: list[ObjectionStorePerfOut] = Field(default_factory=list)
    portfolio_avg_pass_rate: float = 0
    portfolio_trend_90d: list[float] = Field(default_factory=list)
    portfolio_trend_delta: float = 0
    portfolio_trend_direction: str = "stable"
    frequency_trend: str = "stable"
    frequency_data_90d: list[float] = Field(default_factory=list)
    weak_store_count: int = 0
    weak_reps_per_store: list[WeakRepOut] = Field(default_factory=list)
    related_module_ids: list[str] = Field(default_factory=list)
    related_module_title: Optional[str] = None
    is_new: bool = False


class HeatmapStoreOut(BaseModel):
    id: UUID
    name: str
    brand: Optional[str] = None
    region: Optional[str] = None


class HeatmapCellOut(BaseModel):
    store_id: UUID
    objection_category_id: str
    pass_rate: Optional[float] = None
    attempt_volume: int = 0
    level: str = "insufficient"
    trend_delta: float = 0
    trend_direction: str = "stable"


class HeatmapRowOut(BaseModel):
    objection_category_id: str
    name: str
    cells: list[HeatmapCellOut] = Field(default_factory=list)
    portfolio_avg_pass_rate: float = 0
    portfolio_trend_direction: str = "stable"
    portfolio_trend_delta: float = 0
    portfolio_trend_90d: list[float] = Field(default_factory=list)
    frequency_trend: str = "stable"
    weak_store_count: int = 0


class HeatmapColumnSummaryOut(BaseModel):
    store_id: UUID
    avg_pass_rate: Optional[float] = None


class ObjectionHeatmapOut(BaseModel):
    stores: list[HeatmapStoreOut] = Field(default_factory=list)
    rows: list[HeatmapRowOut] = Field(default_factory=list)
    column_summary: list[HeatmapColumnSummaryOut] = Field(default_factory=list)


class ObjectionsSummaryOut(BaseModel):
    category_count: int = 0
    weakest_name: Optional[str] = None
    weakest_avg: Optional[float] = None
    market_signal_count: int = 0
    market_signal_names: list[str] = Field(default_factory=list)


class ObjectionsTabOut(BaseModel):
    summary: ObjectionsSummaryOut = Field(default_factory=ObjectionsSummaryOut)
    categories: list[ObjectionCategoryOut] = Field(default_factory=list)
    heatmap: ObjectionHeatmapOut = Field(default_factory=ObjectionHeatmapOut)


class TrainingDnaStoreOut(BaseModel):
    id: UUID
    name: str
    brand: Optional[str] = None
    region: Optional[str] = None
    city: Optional[str] = None


class TrainingDnaOut(BaseModel):
    group_name: str
    as_of: datetime
    stores: list[TrainingDnaStoreOut] = Field(default_factory=list)
    dna: DnaTabOut = Field(default_factory=DnaTabOut)
    modules: ModulesTabOut = Field(default_factory=ModulesTabOut)
    objections: ObjectionsTabOut = Field(default_factory=ObjectionsTabOut)
    flagged_stale_count: int = 0
    modules_flagged_count: int = 0


class DnaRestoreIn(BaseModel):
    version_id: str
    confirmed: bool = False


class DnaDiffIn(BaseModel):
    from_version_id: str
    to_version_id: str


class DiffTokenOut(BaseModel):
    op: str  # equal | delete | insert
    text: str


class DnaDiffOut(BaseModel):
    item_id: str
    from_version_id: str
    to_version_id: str
    before: str
    after: str
    tokens: list[DiffTokenOut] = Field(default_factory=list)


class ObjectionSuggestedActionOut(BaseModel):
    route: str
    label: str


class ObjectionCellDetailOut(BaseModel):
    objection_category_id: str
    objection_name: str
    store_id: UUID
    store_name: Optional[str] = None
    pass_rate: Optional[float] = None
    attempt_volume: int = 0
    level: str = "insufficient"
    cell_trend_90d: list[float] = Field(default_factory=list)
    cell_trend_delta: float = 0
    cell_trend_direction: str = "stable"
    frequency_trend: str = "stable"
    frequency_data_90d: list[float] = Field(default_factory=list)
    weak_reps: list[WeakRepOut] = Field(default_factory=list)
    related_module_ids: list[str] = Field(default_factory=list)
    related_module_title: Optional[str] = None
    weak_store_count: int = 0
    suggested_action: ObjectionSuggestedActionOut


# ─── Settings & Admin ───────────────────────────────────────────────────────


class UserActivityOut(BaseModel):
    timestamp: datetime
    action: str
    detail: str = ""


class PermissionSummaryOut(BaseModel):
    can: list[str] = Field(default_factory=list)
    cannot: list[str] = Field(default_factory=list)


class SettingsUserOut(BaseModel):
    id: str
    name: str
    email: str
    phone: Optional[str] = None
    role: str
    assigned_store_ids: list[str] = Field(default_factory=list)
    assigned_store_names: list[str] = Field(default_factory=list)
    status: str
    last_login_at: Optional[datetime] = None
    activity_log: list[UserActivityOut] = Field(default_factory=list)
    permission_summary: PermissionSummaryOut = Field(default_factory=PermissionSummaryOut)
    missing_store_assignment: bool = False
    is_inactive_30d: bool = False
    source: str = "profile"
    invite_id: Optional[str] = None


class UsersSummaryOut(BaseModel):
    total: int = 0
    by_role: dict[str, int] = Field(default_factory=dict)
    pending_invitations: int = 0
    inactive_30d: int = 0
    headline: str = ""


class SettingsStoreRefOut(BaseModel):
    id: str
    name: str


class UsersTabOut(BaseModel):
    summary: UsersSummaryOut = Field(default_factory=UsersSummaryOut)
    users: list[SettingsUserOut] = Field(default_factory=list)
    stores: list[SettingsStoreRefOut] = Field(default_factory=list)


class SettingsStoreOut(BaseModel):
    id: str
    name: str
    address: Optional[str] = None
    region_id: Optional[str] = None
    region_name: Optional[str] = None
    status: str
    assigned_admin_ids: list[str] = Field(default_factory=list)
    assigned_admin_names: list[str] = Field(default_factory=list)
    franchise_tags: list[str] = Field(default_factory=list)
    created_at: datetime
    archived_at: Optional[datetime] = None
    brand: Optional[str] = None
    city: Optional[str] = None


class SettingsRegionOut(BaseModel):
    id: str
    name: str
    store_count: int = 0
    store_ids: list[str] = Field(default_factory=list)


class SettingsAdminRefOut(BaseModel):
    id: str
    name: str
    email: str
    role: str = "admin"


class StoresTabOut(BaseModel):
    stores: list[SettingsStoreOut] = Field(default_factory=list)
    regions: list[SettingsRegionOut] = Field(default_factory=list)
    available_admins: list[SettingsAdminRefOut] = Field(default_factory=list)


class NotificationChannelsOut(BaseModel):
    email: bool = True
    in_app: bool = True
    sms: bool = False


class NotificationTriggerOut(BaseModel):
    trigger_category: str
    label: str
    enabled: bool = True
    channels: NotificationChannelsOut = Field(default_factory=NotificationChannelsOut)
    frequency: Optional[str] = None


class QuietHoursOut(BaseModel):
    start: str = "21:00"
    end: str = "07:00"
    exempt_high_severity: bool = True


class NotificationGlobalOut(BaseModel):
    digest_frequency: str = "weekly"
    quiet_hours: QuietHoursOut = Field(default_factory=QuietHoursOut)
    master_mute_until: Optional[datetime] = None
    phone_number: Optional[str] = None


class ChannelAvailabilityOut(BaseModel):
    email: bool = True
    in_app: bool = True
    sms: bool = False


class NotificationsTabOut(BaseModel):
    triggers: list[NotificationTriggerOut] = Field(default_factory=list)
    global_settings: NotificationGlobalOut = Field(default_factory=NotificationGlobalOut)
    channel_availability: ChannelAvailabilityOut = Field(default_factory=ChannelAvailabilityOut)


class SyncHealthDetailOut(BaseModel):
    records_processed: int = 0
    records_failed: int = 0
    failure_reasons: list[str] = Field(default_factory=list)


class FieldMappingOut(BaseModel):
    sales_nest_field: str
    crm_field: str
    is_valid: bool = True


class SyncLogEventOut(BaseModel):
    id: str
    timestamp: datetime
    records_processed: int = 0
    records_failed: int = 0
    status: str
    duration_ms: int = 0
    failure_reasons: list[str] = Field(default_factory=list)
    detail: Optional[str] = None


class IntegrationOut(BaseModel):
    id: str
    name: str
    display_name: str
    connection_status: str
    last_sync_at: Optional[datetime] = None
    last_sync_label: str = "Never synced"
    sync_health_detail: Optional[SyncHealthDetailOut] = None
    sync_health_line: Optional[str] = None
    mapping_summary: str = ""
    field_mappings: list[FieldMappingOut] = Field(default_factory=list)
    sync_log: list[SyncLogEventOut] = Field(default_factory=list)


class IntegrationsTabOut(BaseModel):
    integrations: list[IntegrationOut] = Field(default_factory=list)
    has_any_connected: bool = False
    empty_cta: str = ""


class SettingsAdminOut(BaseModel):
    group_name: str
    as_of: datetime
    users: UsersTabOut = Field(default_factory=UsersTabOut)
    stores: StoresTabOut = Field(default_factory=StoresTabOut)
    notifications: NotificationsTabOut = Field(default_factory=NotificationsTabOut)
    integrations: IntegrationsTabOut = Field(default_factory=IntegrationsTabOut)


class InviteUserIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    role: str = Field(min_length=2, max_length=40)
    store_ids: list[str] = Field(default_factory=list)
    name: Optional[str] = Field(default=None, max_length=120)


class UpdateUserIn(BaseModel):
    role: Optional[str] = None
    store_ids: Optional[list[str]] = None
    phone: Optional[str] = None
    confirmed: bool = False


class DeactivateUserIn(BaseModel):
    confirmed: bool = False


class BulkUsersIn(BaseModel):
    user_ids: list[str] = Field(min_length=1)
    action: str  # deactivate | reassign_store
    store_ids: list[str] = Field(default_factory=list)
    confirmed: bool = False


class CreateStoreIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    address: Optional[str] = Field(default=None, max_length=255)
    region_id: Optional[str] = None
    region_name: Optional[str] = Field(default=None, max_length=120)
    admin_ids: list[str] = Field(default_factory=list)
    franchise_tags: list[str] = Field(default_factory=list)


class UpdateStoreIn(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    address: Optional[str] = None
    region_id: Optional[str] = None
    franchise_tags: Optional[list[str]] = None
    admin_ids: Optional[list[str]] = None
    status: Optional[str] = None
    confirmed: bool = False


class RenameRegionIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class MergeRegionsIn(BaseModel):
    source_region_id: str
    target_region_id: str
    confirmed: bool = False


class UpdateNotificationsIn(BaseModel):
    triggers: Optional[list[NotificationTriggerOut]] = None
    global_settings: Optional[NotificationGlobalOut] = None


class OwnerInvitationOut(BaseModel):
    id: UUID
    email: str
    role: str
    status: str
    organization_id: UUID
    dealership_name: str
    inviter_name: Optional[str] = None
    created_at: datetime
    expires_at: datetime
    accepted_at: Optional[datetime] = None


class OwnerInvitationsOut(BaseModel):
    invitations: list[OwnerInvitationOut]
    pending_count: int
    accepted_count: int


class ConnectIntegrationIn(BaseModel):
    name: str = Field(min_length=2, max_length=40)


class DisconnectIntegrationIn(BaseModel):
    confirmed: bool = False


class UpdateMappingsIn(BaseModel):
    field_mappings: list[FieldMappingOut] = Field(default_factory=list)
