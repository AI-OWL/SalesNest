"""Pydantic schemas for analytics v2 API."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

PrimaryTab = Literal["courses", "training-calls", "voice-delivery"]
SecondarySection = Literal["team", "crm", "onboarding"]
Granularity = Literal["day", "week", "month"]
ScopeType = Literal["self", "rep", "team", "location", "portfolio"]


class KpiOut(BaseModel):
    key: str
    label: str
    value: Optional[float] = None
    unit: Optional[str] = None
    n: int = 0
    delta_abs: Optional[float] = None
    delta_pct: Optional[float] = None
    higher_is_better: bool = True
    status: Optional[str] = None
    sample_label: Optional[str] = None


class HighlightOut(BaseModel):
    id: str
    text: str
    value: Optional[float] = None
    filter_hint: dict[str, str] = Field(default_factory=dict)


class AnalyticsMetaOut(BaseModel):
    primary_tabs: list[PrimaryTab]
    secondary_sections: list[SecondarySection]
    default_tab: PrimaryTab
    min_sample: int
    timezone: str
    suggested_granularity: Granularity
    voice_healthy_ranges: dict[str, tuple[float, float]]
    hatch_module_count: int
    compare_enabled: bool = True


class TabSummaryOut(BaseModel):
    tab: PrimaryTab
    as_of: datetime
    timezone: str
    range_start: date
    range_end: date
    granularity: Granularity
    scope_type: ScopeType
    kpis: list[KpiOut]
    highlights: list[HighlightOut]
    excluded_sessions: int = 0
    excluded_reason_summary: Optional[str] = None
    call_capture_gap_available: bool = False


class RepRowOut(BaseModel):
    user_id: UUID
    name: str
    hire_date: Optional[date] = None
    metrics: dict[str, Optional[float]] = Field(default_factory=dict)
    status: Optional[str] = None
    sparkline: list[Optional[float]] = Field(default_factory=list)


class RepTableOut(BaseModel):
    rows: list[RepRowOut]
    total: int
    page: int
    page_size: int


class FloorReadyRepOut(BaseModel):
    user_id: UUID
    name: str
    status: Literal["ready", "checks_pending", "in_onboarding", "not_enrolled"]


class FloorReadyOut(BaseModel):
    ready: int
    total: int
    pct: Optional[int] = None
    gained_this_week: int
    reps: list[FloorReadyRepOut]


class ObjectionCategoryOut(BaseModel):
    label: str
    raised: int
    overcome: int


class ObjectionScoreOut(BaseModel):
    score: Optional[int] = None
    previous: Optional[int] = None
    delta: Optional[int] = None
    target: int
    roleplay_score: Optional[int] = None
    roleplay_count: int
    real_call_score: Optional[int] = None
    real_call_count: int
    categories: list[ObjectionCategoryOut]


class AttentionRepOut(BaseModel):
    user_id: UUID
    name: str
    overdue: int
    practice_sessions: int
    missed_goal: bool
    uncertified_walkarounds: int


class CoachingRepOut(AttentionRepOut):
    """A row in "Reps needing attention": broader than the overdue/uncertified KPI."""

    status: Literal["ready", "checks_pending", "in_onboarding", "not_enrolled"]
    group: Optional[str] = None  # team name, else job title, else "New hire"
    practice_score: Optional[int] = None
    practice_scored: int = 0
    call_score: Optional[int] = None
    calls_scored: int = 0
    flagged_calls: int = 0
    missed_objections: int = 0
    missed_objection_type: Optional[str] = None
    urgent: bool = False


class RosterRepOut(CoachingRepOut):
    """Every rep, for the Team members roster."""

    needs_attention: bool = False
    team: Optional[str] = None  # team name or job title, for roster filters
    modules_done: int = 0
    modules_total: int = 0
    last_active_at: Optional[datetime] = None
    nudged_at: Optional[datetime] = None  # set while a nudge is still in its cooldown


class CallFlagOut(BaseModel):
    session_id: UUID
    rep_name: str
    client_name: Optional[str] = None
    reason: str


class CallAlertsOut(BaseModel):
    flags: int
    analyzed_calls: int
    items: list[CallFlagOut]


class SkillScoreOut(BaseModel):
    key: str
    label: str
    score: Optional[int] = None
    samples: int


class RepSkillsOut(BaseModel):
    user_id: UUID
    name: str
    score: Optional[int] = None  # mean of this rep's scored skills
    skills: list[SkillScoreOut]


class SkillFocusOut(BaseModel):
    window_days: int
    target: int
    skills: list[SkillScoreOut]
    reps: list[RepSkillsOut] = []


class OverviewKpisOut(BaseModel):
    window_days: int
    weekly_practice_goal: int
    floor_ready: FloorReadyOut
    objection: ObjectionScoreOut
    attention: list[AttentionRepOut]
    call_alerts: CallAlertsOut
    skill_focus: SkillFocusOut
    coaching: list[CoachingRepOut] = []
    roster: list[RosterRepOut] = []


# Member profile


class ProfileTeamOut(BaseModel):
    id: UUID
    name: str
    members: int
    joined_at: Optional[datetime] = None
    created: bool = False  # built this team without being a member


class ProfileMetricOut(BaseModel):
    label: str
    score: int
    samples: int = 1
    delta: Optional[int] = None


class ProfileObjectionOut(BaseModel):
    objection: str
    overcome: bool
    response: str = ""
    better: str = ""


class ProfileSessionOut(BaseModel):
    """A roleplay or a real call."""

    id: UUID
    kind: Literal["roleplay", "course", "uploaded", "call"]
    title: str
    persona: Optional[str] = None
    difficulty: Optional[str] = None
    at: datetime
    duration_seconds: int = 0
    score: Optional[int] = None
    flag: Optional[str] = None
    headline: str = ""
    summary: str = ""
    metrics: list[ProfileMetricOut] = []
    strengths: list[str] = []
    improvements: list[str] = []
    objections: list[ProfileObjectionOut] = []


class ProfileModuleOut(BaseModel):
    title: str
    status: Literal["completed", "in_progress", "not_started"]
    completed_at: Optional[datetime] = None
    score: Optional[int] = None
    time_seconds: int = 0


class ProfileCourseOut(BaseModel):
    id: UUID
    title: str
    status: Literal["completed", "in_progress", "not_started", "overdue"]
    assigned_at: Optional[datetime] = None  # None = started on their own
    due_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    modules: list[ProfileModuleOut]


class ProfileAssignmentOut(BaseModel):
    id: UUID
    kind: Literal["roleplay", "course", "module", "task"]
    title: str
    source: str
    status: Literal["completed", "open", "overdue"]
    assigned_at: datetime
    due_at: Optional[datetime] = None
    best_score: Optional[int] = None


class ProfileGoalOut(BaseModel):
    year: int
    month: int
    sales: float
    target: float


class ProfileAchievementOut(BaseModel):
    title: str
    description: str = ""
    unlocked_at: datetime


class MemberProfileOut(BaseModel):
    job_title: Optional[str] = None
    hire_date: Optional[date] = None
    last_login: Optional[date] = None
    teams: list[ProfileTeamOut]
    summary: RosterRepOut
    practice_goal: int
    target: int
    objection: ObjectionScoreOut
    focus_skills: list[SkillScoreOut]
    practice_delta: Optional[int] = None
    call_delta: Optional[int] = None
    practice_seconds: int = 0
    skills: list[ProfileMetricOut]
    sessions: list[ProfileSessionOut]
    courses: list[ProfileCourseOut]
    assignments: list[ProfileAssignmentOut]
    goals: list[ProfileGoalOut]
    personal_goals: list[str] = []
    focus_areas: list[str] = []
    total_sessions: int = 0
    total_seconds: int = 0
    xp: int = 0
    level: int = 1
    streak: int = 0
    best_streak: int = 0
    achievements: list[ProfileAchievementOut]
