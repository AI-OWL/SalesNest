"""Pydantic response models for the analytics suite (no default-populated metrics)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel


class DeltaOut(BaseModel):
    value: Optional[float] = None
    pct: Optional[float] = None
    direction: Literal["up", "down", "flat", "unknown"] = "unknown"


class InsightItemOut(BaseModel):
    label: str
    sentence: str
    metric_key: str


class InsightCardOut(BaseModel):
    items: list[InsightItemOut]
    generated_at: datetime
    since: datetime
    empty_message: Optional[str] = None
    sample_size: int = 0


class FunnelStageOut(BaseModel):
    key: str
    label: str
    count: int


class FunnelConversionOut(BaseModel):
    from_key: str
    to_key: str
    pct: Optional[float] = None


class FunnelOut(BaseModel):
    stages: list[FunnelStageOut]
    conversions: list[FunnelConversionOut]
    dropped_count: int
    sample_size: int
    empty_message: Optional[str] = None
    window: str


class TeamRepRowOut(BaseModel):
    user_id: str
    name: str
    status: Literal["at_risk", "ramping", "on_track"]
    score: Optional[float] = None
    score_delta: Optional[float] = None
    last_active_at: Optional[datetime] = None
    pipeline_amount: Optional[float] = None
    sample_size: int = 0


class TeamPerformanceOut(BaseModel):
    reps: list[TeamRepRowOut]
    sample_size: int
    empty_message: Optional[str] = None
    window: str


class RampingHireOut(BaseModel):
    user_id: str
    name: str
    weeks_elapsed: float
    benchmark_weeks: float
    progress_pct: Optional[float] = None
    on_plan: bool


class RampingOut(BaseModel):
    trend: list[dict[str, Any]]
    active_hires: list[RampingHireOut]
    sample_size: int
    empty_message: Optional[str] = None
    hidden: bool = False
    window: str
    avg_ramp_weeks: Optional[float] = None
    avg_ramp_delta: Optional[float] = None


class ThroughputBusySlotOut(BaseModel):
    label: str
    count: int


class ThroughputArchetypeOut(BaseModel):
    name: str
    count: int


class ThroughputOut(BaseModel):
    sessions_started: int
    sessions_completed: int
    completion_rate_pct: Optional[float] = None
    avg_sessions_per_active_rep_per_week: Optional[float] = None
    busy_hours: list[ThroughputBusySlotOut]
    busy_days: list[ThroughputBusySlotOut]
    archetypes: list[ThroughputArchetypeOut]
    least_used_archetype: Optional[str] = None
    sample_size: int
    empty_message: Optional[str] = None
    window: str
    completion_delta: Optional[float] = None


class SkillGapCellOut(BaseModel):
    user_id: str
    name: str
    dimension: str
    score: Optional[float] = None
    band: Literal["strong", "ok", "weak", "none"] = "none"


class SkillGapRepOut(BaseModel):
    user_id: str
    name: str
    weakest_dimension: str
    score: Optional[float] = None


class SkillGapsOut(BaseModel):
    team_weakest_dimension: Optional[str] = None
    dimensions: list[dict[str, Any]]
    per_rep: list[SkillGapRepOut]
    heatmap: list[SkillGapCellOut]
    sample_size: int
    empty_message: Optional[str] = None
    window: str


class OutcomeProofOut(BaseModel):
    practiced_close_rate_pct: Optional[float] = None
    no_practice_close_rate_pct: Optional[float] = None
    practiced_sample_size: int = 0
    no_practice_sample_size: int = 0
    min_sample_size: int
    ready: bool
    empty_message: Optional[str] = None
    window: str


class EngagementOut(BaseModel):
    drops_posted: int
    cred_awarded: int
    most_reacted_drop: Optional[str] = None
    follow_edges: int
    sample_size: int
    empty_message: Optional[str] = None
    window: str
    drops_delta: Optional[float] = None


class ContentHealthStateOut(BaseModel):
    key: Literal["verified", "likely", "disputed", "unknown"]
    label: str
    count: int


class ContentHealthFlaggedOut(BaseModel):
    field_key: str
    field_label: str
    state: str


class ContentHealthOut(BaseModel):
    states: list[ContentHealthStateOut]
    unresolved_conflicts: int
    flagged: list[ContentHealthFlaggedOut]
    all_current: bool
    sample_size: int
    empty_message: Optional[str] = None
    window: str


class AssignmentRepOut(BaseModel):
    user_id: str
    name: str
    status: str


class AssignmentRowOut(BaseModel):
    assignment_id: str
    title: str
    due_at: Optional[datetime] = None
    completions: list[AssignmentRepOut]
    completed_count: int
    total_count: int


class AssignmentsOut(BaseModel):
    assignments: list[AssignmentRowOut]
    sample_size: int
    empty_message: Optional[str] = None
    window: str


class LocationRowOut(BaseModel):
    dealership_id: str
    name: str
    momentum_score: Optional[float] = None
    risk_rank: int
    sample_size: int = 0


class LocationComparisonOut(BaseModel):
    locations: list[LocationRowOut]
    sample_size: int
    hidden: bool = False
    empty_message: Optional[str] = None
    window: str
