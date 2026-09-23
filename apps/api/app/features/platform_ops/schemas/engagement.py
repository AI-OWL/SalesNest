from __future__ import annotations

from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

TrendDirection = Literal["up", "down", "flat", "unknown"]
RiskLevel = Literal["healthy", "watch", "at_risk", "critical"]
SignalSeverity = Literal["watch", "at_risk", "critical"]
RiskRule = Literal[
    "no_login",
    "low_completion",
    "no_enrollments",
    "admin_inactive",
    "engagement_decline",
]


class ActivityMetricsOut(BaseModel):
    dau: int = 0
    wau: int = 0
    mau: int = 0
    admin_wau: int = 0
    rep_wau: int = 0
    team_size: int = 0
    active_rate_pct: int = 0
    trend: TrendDirection = "unknown"
    trend_pct: int = 0


class FeatureAdoptionOut(BaseModel):
    library: bool = False
    analytics: bool = False
    integrations: bool = False
    coaching: bool = False
    adoption_score: int = 0
    library_usage_count: int = 0
    analytics_sessions: int = 0
    integration_count: int = 0
    coaching_sessions: int = 0


class LearningEngagementOut(BaseModel):
    total_enrollments: int = 0
    completed_enrollments: int = 0
    completion_rate_pct: int = 0
    modules_started: int = 0
    modules_completed: int = 0
    pass_rate_pct: int = 0
    avg_time_spent_minutes: int = 0
    training_sessions: int = 0
    training_completed: int = 0
    drop_off_module: Optional[str] = None


class AtRiskSignalOut(BaseModel):
    rule: RiskRule
    label: str
    severity: SignalSeverity
    message: str


class OrgEngagementOut(BaseModel):
    organization_id: UUID
    organization_name: str
    industry: Optional[str] = None
    health_score: int = 0
    risk_level: RiskLevel = "healthy"
    activity: ActivityMetricsOut
    adoption: FeatureAdoptionOut
    learning: LearningEngagementOut
    at_risk_signals: List[AtRiskSignalOut] = Field(default_factory=list)
    days_since_onboarding: Optional[int] = None
    time_to_first_session_days: Optional[int] = None


class OrgEngagementListResponse(BaseModel):
    items: List[OrgEngagementOut]
    total: int
    page: int
    limit: int


class EngagementOverviewOut(BaseModel):
    total_orgs: int = 0
    healthy_orgs: int = 0
    at_risk_orgs: int = 0
    platform_dau: int = 0
    platform_wau: int = 0
    platform_mau: int = 0
    avg_health_score: int = 0
    avg_completion_rate_pct: int = 0
    active_at_risk_rules: int = 0


class AdoptionMatrixRowOut(BaseModel):
    organization_id: UUID
    organization_name: str
    library: bool
    analytics: bool
    integrations: bool
    coaching: bool
    adoption_score: int


class AdoptionMatrixResponse(BaseModel):
    items: List[AdoptionMatrixRowOut]
    totals: FeatureAdoptionOut


class CohortBenchmarkOut(BaseModel):
    segment: str
    segment_type: str
    org_count: int = 0
    avg_health_score: int = 0
    avg_wau_rate_pct: int = 0
    avg_completion_rate_pct: int = 0
    avg_time_to_value_days: Optional[int] = None
    median_health_score: int = 0


class BenchmarkComparisonOut(BaseModel):
    organization_id: UUID
    organization_name: str
    industry: Optional[str] = None
    health_score: int
    cohort_segment: str
    vs_cohort_health_pct: int = 0
    vs_cohort_completion_pct: int = 0
    time_to_value_days: Optional[int] = None
    cohort_median_time_to_value_days: Optional[int] = None


class BenchmarksResponse(BaseModel):
    cohorts: List[CohortBenchmarkOut]
    comparisons: List[BenchmarkComparisonOut]
