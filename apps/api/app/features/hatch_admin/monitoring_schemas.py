"""
Hatch Admin Monitoring Schemas - Pydantic DTOs for rep progress monitoring
"""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class ModuleProgressSummary(BaseModel):
    module_id: UUID
    module_title: str
    order_index: int
    status: str
    blocks_completed: int = 0
    blocks_total: int = 0
    milestone_call_passed: Optional[bool] = None
    assessment_quiz_passed: Optional[bool] = None
    time_spent_seconds: int = 0
    # End-of-module voice practice (module_metadata.end_of_module_practice + progress.module_practice)
    end_of_module_voice_enabled: bool = False
    voice_practice_passed: Optional[bool] = None
    voice_practice_attempts: int = 0
    voice_practice_last_score: Optional[float] = None


class RepProgressSummary(BaseModel):
    user_id: UUID
    course_id: Optional[UUID] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    enrollment_status: str
    enrolled_at: datetime
    # Read-only provenance for Team / monitoring when status is graduated
    graduated_at: Optional[datetime] = None
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0
    # Average of milestone / assessment scores where present (0 if none)
    avg_score: float = 0.0
    last_active_at: Optional[datetime] = None
    # Modules with end-of-module voice enabled where the rep has not yet passed the drill
    voice_practice_pending: int = 0


class RepDetailedProgress(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    enrollment_id: UUID
    enrollment_status: str
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    modules: list[ModuleProgressSummary] = []
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0
    total_time_spent_seconds: int = 0


class AllRepsProgressResponse(BaseModel):
    reps: list[RepProgressSummary] = []
    total_enrolled: int = 0
    total_completed: int = 0
    total_graduated: int = 0


class CompletionPoint(BaseModel):
    date: str
    completion_pct: float


class StudyTimeDayPoint(BaseModel):
    """Mon–Sun study minutes from real training session durations."""

    day: str
    minutes: int = 0


class LoginActivityCell(BaseModel):
    """Login / practice activity density (dow 0=Mon, hour_slot 0..5)."""

    dow: int
    hour_slot: int
    count: int = 0


class ProgressStatusPoint(BaseModel):
    """As-of daily module status counts derived from started_at / completed_at."""

    date: str
    done: int = 0
    active: int = 0
    pending: int = 0


class ScoreBucket(BaseModel):
    label: str
    count: int


class HeatmapCell(BaseModel):
    module_id: str
    module_title: str
    user_id: str
    rep_name: str
    score: Optional[float] = None
    status: str  # passed | failed | not_started | in_progress
    format: str = "async"  # live_sim | async | quiz | milestone
    workspace_health_status: Optional[str] = None  # on_track | at_risk | behind
    end_of_module_voice_enabled: bool = False
    voice_practice_passed: Optional[bool] = None
    voice_practice_attempts: int = 0
    voice_practice_last_score: Optional[float] = None


class WorkspaceKpiSnapshot(BaseModel):
    """
    Workspace KPI strip.

    People-count totals match Team/Analytics enrollment totals. Sessions and
    completion comparison remain scoped to the selected window vs the prior
    equal-length period.
    """

    enrolled: int = 0
    enrolled_delta: Optional[float] = None
    avg_completion: float = 0.0
    avg_completion_delta: Optional[float] = None
    sessions: int = 0
    sessions_delta: Optional[float] = None
    graduated: int = 0
    graduated_delta: Optional[float] = None


class TeamAnalyticsResponse(BaseModel):
    completion_over_time: list[CompletionPoint] = []
    score_distribution: list[ScoreBucket] = []
    heatmap: list[HeatmapCell] = []
    modules_published: int = 0
    workspace_kpis: Optional[WorkspaceKpiSnapshot] = None
    study_time_by_day: list[StudyTimeDayPoint] = []
    login_activity: list[LoginActivityCell] = []
    progress_status_over_time: list[ProgressStatusPoint] = []
    range_days: int = 30
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class RepSkillSessionRow(BaseModel):
    name: str
    date: str
    score: int


class AnalyticsSearchableMember(BaseModel):
    """Rep row for analytics member search (scoped to viewer's team)."""

    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    progress_percent: float = 0.0


class AnalyticsSearchableMembersResponse(BaseModel):
    members: list[AnalyticsSearchableMember] = []


class AnalyticsOverviewResponse(BaseModel):
    """Single payload for the admin analytics page — avoids multiple round trips."""

    reps: list[RepProgressSummary] = []
    total_enrolled: int = 0
    total_completed: int = 0
    total_graduated: int = 0
    completion_over_time: list[CompletionPoint] = []
    score_distribution: list[ScoreBucket] = []
    heatmap: list[HeatmapCell] = []
    modules_published: int = 0
    workspace_kpis: Optional[WorkspaceKpiSnapshot] = None
    study_time_by_day: list[StudyTimeDayPoint] = []
    login_activity: list[LoginActivityCell] = []
    progress_status_over_time: list[ProgressStatusPoint] = []
    range_days: int = 30
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class MemberAnalyticsSliceResponse(BaseModel):
    """Member drill-down without reloading the full team overview."""

    detail: Optional[RepDetailedProgress] = None
    sessions: list[RepSkillSessionRow] = []
    study_time_by_day: list[StudyTimeDayPoint] = []
    login_activity: list[LoginActivityCell] = []
    progress_status_over_time: list[ProgressStatusPoint] = []
    range_days: int = 30
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class AdminCohortTeam(BaseModel):
    """Hatch course cohort shown as a team in skill analytics."""

    id: str
    name: str
    color: str
    rep_count: int = 0


class AdminCohortsResponse(BaseModel):
    teams: list[AdminCohortTeam] = []


class RepCourseRecRow(BaseModel):
    title: str
    reason: str
    course_id: str


class RepSkillAnalyticsResponse(BaseModel):
    sessions: list[RepSkillSessionRow] = []
    deltas: dict[str, int] = {}
    trend: int = 0
    course_recs: list[RepCourseRecRow] = []


class RepFlagCreateRequest(BaseModel):
    rep_id: str
    reason: str = "coaching"


class RepFlagRow(BaseModel):
    rep_id: str
    reason: str
    created_at: datetime


class RepFlagsListResponse(BaseModel):
    flagged_rep_ids: list[str] = []


class ModuleActivityRow(BaseModel):
    id: str
    category: str  # simulation | coaching | operations | system
    body: str
    occurred_at: str


class ModuleScoreTrendPoint(BaseModel):
    date: str
    avg_score: float
    completions: int = 0


class ModuleCoachingBullet(BaseModel):
    text: str


class ModuleAnalyticsResponse(BaseModel):
    module_id: str
    module_title: str
    module_code: str
    order_index: int
    format: str  # live_sim | async | quiz | milestone
    course_title: str
    target_date: str
    rep_count: int = 0
    passed_count: int = 0
    in_progress_count: int = 0
    not_started_count: int = 0
    pass_rate: int = 0
    completion_pct: float = 0.0
    avg_score: Optional[float] = None
    health_status: str = "on_track"  # on_track | at_risk | behind
    health_status_source: str = "derived"  # derived | manual
    score_trend: list[ModuleScoreTrendPoint] = []
    activity: list[ModuleActivityRow] = []
    coaching_focus: list[ModuleCoachingBullet] = []
    range_days: int = 30


class ModuleHealthUpdateRequest(BaseModel):
    health_status: str  # on_track | at_risk | behind


class ModuleHealthUpdateResponse(BaseModel):
    ok: bool = True
    health_status: str
    health_status_source: str = "manual"
