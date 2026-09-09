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
    turnover: list[TurnoverRiskRowOut]
    retentionCorrelation: list[RetentionBandPointOut]
    confidenceGap: list[ConfidenceCompetenceRowOut]


# ─── Coaching & Actions (LMS-backed; no invented lift / revenue / calendars) ─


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
    revenuePerMonth: Optional[int] = None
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
