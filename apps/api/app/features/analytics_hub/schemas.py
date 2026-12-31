"""Contracts for /api/v1/analytics. A missing measurement is always null, never 0."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, computed_field, model_validator

LOW_CONFIDENCE_N = 5
MAX_RANGE_DAYS = 366

DateRange = Literal["7d", "30d", "90d", "custom"]
Source = Literal["all", "practice", "real_calls"]
Tab = Literal["revenue-activation", "teams", "reps", "real-calls", "courses"]
GroupBy = Literal["rooftop", "role"]
Viewer = Literal["rep", "manager", "owner"]


class AnalyticsFilters(BaseModel):
    date_range: DateRange = "30d"
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    rooftop_id: Optional[UUID] = None
    role: Optional[str] = None
    source: Source = "all"

    @model_validator(mode="after")
    def _check_dates(self):
        if self.date_range != "custom":
            if self.start_date or self.end_date:
                raise ValueError("start_date and end_date need date_range=custom")
            return self
        if not self.start_date or not self.end_date:
            raise ValueError("A custom range needs start_date and end_date")
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        if (self.end_date - self.start_date).days >= MAX_RANGE_DAYS:
            raise ValueError(f"Pick a range of up to {MAX_RANGE_DAYS} days")
        if not (2000 <= self.start_date.year and self.end_date.year <= 2100):
            raise ValueError("Dates are out of range")
        return self


class Sampled(BaseModel):
    sample_size: int = 0

    @computed_field
    @property
    def low_confidence(self) -> bool:
        return self.sample_size < LOW_CONFIDENCE_N


class MetaOut(Sampled):
    start_date: date
    end_date: date
    granularity: Literal["day", "week"]
    generated_at: datetime
    practice_goal: int
    score_target: int


class RooftopOut(BaseModel):
    id: UUID
    name: str


class FilterOptionsOut(BaseModel):
    viewer: Viewer
    rooftops: list[RooftopOut]
    roles: list[str]
    crm_connected: bool
    can_sync_crm: bool


# --- revenue activation ---


class KpiOut(Sampled):
    value: Optional[float] = None
    delta: Optional[float] = None
    unit: Literal["points", "currency", "deals", "days"]
    # Why `value` is null, so the UI can pick the right empty state.
    empty_reason: Optional[str] = None


class RevenueKpisOut(BaseModel):
    practice_to_live_gap: KpiOut
    pipeline_influenced: KpiOut
    avg_ramp_days: KpiOut
    conversion_lift: KpiOut


class AnnotationOut(BaseModel):
    type: Literal["course_launch", "company_dna", "promotion", "crm_spike", "score_shift"]
    label: str
    description: str


class TimelinePointOut(Sampled):
    bucket: date
    units_closed: Optional[int] = None
    revenue_closed: Optional[float] = None
    avg_practice_score: Optional[float] = None
    avg_call_score: Optional[float] = None
    event_annotations: list[AnnotationOut] = []


class FunnelStageOut(Sampled):
    stage: Literal["lead", "appointment", "show", "closed_won"]
    coached_cohort: Optional[int] = None
    low_practice_cohort: Optional[int] = None


class CohortPointOut(Sampled):
    rep_id: UUID
    name: str
    practice_sessions: int
    close_rate: float
    cohort: Literal["coached", "low_practice"]


class RevenueActivationOut(BaseModel):
    meta: MetaOut
    crm_connected: bool
    crm_deals: int
    crm_deals_attributed: int
    outcome_source: Optional[Literal["crm", "calls"]] = None
    kpis: RevenueKpisOut
    timeline: list[TimelinePointOut]
    conversion_funnel: list[FunnelStageOut]
    cohort_scatter: list[CohortPointOut]


class CrmSyncOut(BaseModel):
    synced: int
    attributed: int


# --- teams ---


class SparkPointOut(Sampled):
    ts: date
    score: float


class TeamRowOut(Sampled):
    id: str
    name: str
    total_reps: int
    active_reps: int
    goal_attainment_pct: Optional[float] = None
    avg_practice_score: Optional[float] = None
    avg_call_score: Optional[float] = None
    top_skill_gap: Optional[str] = None
    manager_review_rate_pct: Optional[float] = None
    auto_roleplays_assigned: int
    reviewed_calls: int
    auto_roleplays_completed: int
    unreviewed_flagged_calls: int
    sparkline_points: list[SparkPointOut]


class CoachingAuditOut(Sampled):
    reviewed_calls: int
    auto_roleplays_assigned: int
    auto_roleplays_completed: int
    unreviewed_flagged_calls: int


class DataCoverageOut(BaseModel):
    total_calls: int
    total_roleplays: int
    crm_connected: bool


class StoreBenchmarkOut(Sampled):
    avg_practice_score: Optional[float] = None
    avg_call_score: Optional[float] = None
    top_20_score: Optional[float] = None


class TeamsOut(BaseModel):
    meta: MetaOut
    group_by: GroupBy
    rows: list[TeamRowOut]
    coaching_audit: CoachingAuditOut
    data_coverage: DataCoverageOut
    benchmark: StoreBenchmarkOut


# --- reps ---


class RepRowOut(Sampled):
    rep_id: UUID
    full_name: str
    avatar_url: Optional[str] = None
    role: str
    rooftop_name: str
    hatch_progress_pct: Optional[float] = None
    practice_sessions: int
    avg_practice_score: Optional[float] = None
    avg_call_score: Optional[float] = None
    score_delta_30d: Optional[float] = None
    top_skill_gap: Optional[str] = None


class RepsOut(BaseModel):
    meta: MetaOut
    reps: list[RepRowOut]


class CurvePointOut(Sampled):
    bucket: date
    practice_score: Optional[float] = None
    real_call_score: Optional[float] = None
    store_top_20_benchmark: Optional[float] = None


class SkillOut(Sampled):
    key: str
    label: str
    score: Optional[float] = None


class DeliveryOut(Sampled):
    talk_to_listen_ratio: Optional[float] = None  # % of words spoken by the rep
    speaking_pace_wpm: Optional[float] = None
    filler_words_per_min: Optional[float] = None
    tone_score: Optional[float] = None


class ClosedLoopOut(BaseModel):
    call_evaluation_id: UUID
    call_at: datetime
    client_name: Optional[str] = None
    flag_reason: Optional[str] = None
    call_score: Optional[float] = None
    roleplay_assignment_id: UUID
    roleplay_title: str
    assigned_at: datetime
    status: Literal["assigned", "overdue", "completed"]
    completed_at: Optional[datetime] = None
    completion_score: Optional[float] = None
    subsequent_call_score: Optional[float] = None
    subsequent_call_at: Optional[datetime] = None


class RepDetailOut(BaseModel):
    meta: MetaOut
    rep: RepRowOut
    curve_start: date
    curve_end: date
    improvement_curve: list[CurvePointOut]
    skill_radar: list[SkillOut]
    delivery_metrics: DeliveryOut
    closed_loop_history: list[ClosedLoopOut]


# --- real calls ---


class ChannelPointOut(Sampled):
    bucket: date
    source_tool: str
    total_calls: int
    flagged_calls: int


class ObjectionOut(Sampled):
    category: str
    mention_count: int
    recovery_rate_pct: Optional[float] = None
    lost_deal_count: int
    estimated_gross_risk: Optional[float] = None


class WhisperImpactOut(Sampled):
    triggered_count: int
    accepted_count: int
    assisted_recovery_pct: Optional[float] = None
    unassisted_recovery_pct: Optional[float] = None


class FlaggedCallOut(BaseModel):
    call_evaluation_id: UUID
    rep_id: UUID
    rep_name: str
    client_name: Optional[str] = None
    source_tool: str
    occurred_at: datetime
    overall_score: Optional[float] = None
    flag_reason: str
    quote: Optional[str] = None
    quote_offset_seconds: Optional[int] = None
    can_generate_roleplay: bool
    assigned_scenario_id: Optional[UUID] = None
    captured: bool


class FlaggedFeedOut(BaseModel):
    items: list[FlaggedCallOut]
    page: int
    page_size: int
    total: int


class RealCallsOut(BaseModel):
    meta: MetaOut
    channel_volume: list[ChannelPointOut]
    top_objections: list[ObjectionOut]
    whisper_impact: Optional[WhisperImpactOut] = None
    flagged_feed: FlaggedFeedOut


# --- courses ---


class CourseRowOut(Sampled):
    course_id: UUID
    title: str
    assigned_count: int
    completion_pct: Optional[float] = None
    first_try_pass_pct: Optional[float] = None
    avg_retries: Optional[float] = None
    test_out_count: int
    pre_course_call_score: Optional[float] = None
    post_course_call_score: Optional[float] = None
    lift_pts: Optional[float] = None
    lift_sample_size: int = 0


class HatchStepOut(Sampled):
    step: int
    module: str
    assigned: int
    started: int
    completed: int
    retries: int


class HatchFunnelOut(BaseModel):
    course_id: UUID
    title: str
    steps: list[HatchStepOut]


class CoursesOut(BaseModel):
    meta: MetaOut
    courses: list[CourseRowOut]
    hatch_funnel: list[HatchFunnelOut]
