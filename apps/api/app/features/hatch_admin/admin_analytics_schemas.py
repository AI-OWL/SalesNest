"""DTOs for computed admin analytics section payloads (insights, briefs, summaries)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel

AnalyticsTone = Literal["green", "amber", "red", "neutral", "info"]
TrafficTone = Literal["green", "yellow", "red", "neutral"]
QueuePriority = Literal["talk", "unblock", "practice"]
RampStage = Literal["Watch", "Know", "Practice", "Certified", "Live"]
DnaAreaHealth = Literal["strong", "solid", "gap"]
RepCourseStatus = Literal["certified", "on_track", "stuck", "not_started"]
LessonHealth = Literal["on_track", "at_risk", "behind"]
ConnectionHealth = Literal["healthy", "warning", "error", "inactive"]

ADMIN_EMPTY = "None"


class AdminInsightHighlight(BaseModel):
    label: str
    value: str
    tone: Optional[AnalyticsTone] = None


class AdminSectionInsightResponse(BaseModel):
    tone: AnalyticsTone = "neutral"
    headline: str = ""
    summary: str = ""
    highlights: list[AdminInsightHighlight] = []
    actions: list[str] = []


class BriefPerson(BaseModel):
    user_id: str
    name: str
    why: str


class MorningQueueRow(BaseModel):
    user_id: str
    name: str
    why: str
    action: str
    due: str
    severity: int
    priority: QueuePriority


class SkillBarRep(BaseModel):
    name: str
    score: int


class SkillBarDetail(BaseModel):
    module_title: str
    avg_score: int
    sample_count: int
    weakest_reps: list[SkillBarRep] = []
    kind: str = "module"


class SkillBar(BaseModel):
    name: str
    score: int
    details: list[SkillBarDetail] = []


class RampRow(BaseModel):
    user_id: str
    name: str
    day: int
    stage: RampStage
    on_plan: bool


class SnapshotSeriesPoint(BaseModel):
    label: str
    value: int
    display: str


class SnapshotStat(BaseModel):
    id: str
    label: str
    value: str
    tone: TrafficTone
    hint: str
    people: list[BriefPerson] = []
    series: list[SnapshotSeriesPoint] = []
    series_caption: str = ""


class TrafficTile(BaseModel):
    id: Literal["ready", "at_risk", "live_score", "ramp", "coaching"]
    label: str
    value: str
    tone: TrafficTone
    hint: str
    action_hint: str
    people: list[BriefPerson] = []


class SkillLeakBlock(BaseModel):
    sentence: str
    strongest: SkillBar
    weakest: SkillBar
    # Middle / typical — only set when 3+ distinct scored skill categories exist.
    ok: Optional[SkillBar] = None


class LackingCourseRow(BaseModel):
    module_title: str
    behind_count: int
    people: list[BriefPerson] = []


class RepTrendPoint(BaseModel):
    date: str
    avg_score: Optional[float] = None
    sessions: int = 0


class RepTrendRow(BaseModel):
    user_id: str
    name: str
    points: list[RepTrendPoint] = []
    wow_score_delta: Optional[float] = None
    wow_sessions_delta: Optional[int] = None


class RampBucket(BaseModel):
    label: str
    count: int = 0


class ManagerBriefResponse(BaseModel):
    headline: str
    tiles: list[TrafficTile] = []
    snapshot: list[SnapshotStat] = []
    morning_queue: list[MorningQueueRow] = []
    skill_leak: Optional[SkillLeakBlock] = None
    ramp: list[RampRow] = []
    lacking_courses: list[LackingCourseRow] = []
    rep_trends: list[RepTrendRow] = []
    ramp_distribution: list[RampBucket] = []


class VoiceSummaryResponse(BaseModel):
    practice_sessions: int = 0
    completed_sessions: int = 0
    in_progress_sessions: int = 0
    abandoned_sessions: int = 0
    dropped_sessions: int = 0
    dropped_rate_pct: Optional[float] = None
    scored_sessions: int = 0
    voice_sessions: int = 0
    text_sessions: int = 0
    completion_pct: Optional[int] = None
    scored_pct: Optional[int] = None
    avg_score: Optional[float] = None
    avg_duration_seconds: Optional[int] = None
    needs_coaching_reps: int = 0
    weakest_skill: Optional[str] = None
    weakest_skill_score: Optional[float] = None
    active_reps: int = 0


class CrmSyncSummaryResponse(BaseModel):
    connected_crms: int = 0
    connected_workspaces: int = 0
    deals_in_dna: int = 0
    objections_in_dna: int = 0
    sync_errors: int = 0
    sync_success_rate: Optional[float] = None
    workspace_sync_runs: int = 0
    workspace_events_ingested: int = 0
    total_connections: int = 0
    healthy_connections: int = 0
    problem_connections: int = 0


class ConnectionHealthItem(BaseModel):
    key: str
    kind: str
    provider: str
    status: str
    detail: str


class ConnectionHealthBucket(BaseModel):
    health: ConnectionHealth
    label: str
    count: int
    connections: list[ConnectionHealthItem] = []


class CourseOptionRow(BaseModel):
    id: str
    title: str
    lesson_count: int = 0


class CourseSummaryResponse(BaseModel):
    course_title: str = "Program"
    lesson_count: int = 0
    enrolled_reps: int = 0
    avg_progress_pct: int = 0
    course_completion_pct: int = 0
    avg_pass_rate: Optional[int] = None
    stuck_reps: int = 0
    friction_lesson: Optional[str] = None


class LessonCardRow(BaseModel):
    module_id: str
    order: int = 0
    title: str
    format: Optional[str] = None
    assigned: int = 0
    passed: int = 0
    in_progress: int = 0
    pass_rate: Optional[int] = None
    avg_score: Optional[int] = None
    avg_attempts: Optional[float] = None
    avg_minutes: Optional[int] = None
    longer_than_usual: bool = False
    health: LessonHealth = "on_track"


class RepCourseRowResponse(BaseModel):
    user_id: str
    name: str
    progress_pct: int = 0
    completed_modules: int = 0
    total_modules: int = 0
    passed_modules: int = 0
    avg_score: Optional[int] = None
    current_module: Optional[str] = None
    status: RepCourseStatus = "on_track"
    last_active: Optional[str] = None


class DnaAreaRowResponse(BaseModel):
    key: str
    label: str
    score: int = 0
    health: DnaAreaHealth = "gap"
    on_track: bool = False


class DnaGapRowResponse(BaseModel):
    dimension: str
    label: str
    score: int = 0
    weight_pct: int = 0
    potential_gain: int = 0
    missing: list[str] = []
    health: DnaAreaHealth = "gap"


class DnaSummaryResponse(BaseModel):
    overall_pct: int = 0
    remaining_gain: int = 0
    gap_count: int = 0
    on_track_count: int = 0
    org_ready: bool = False
    has_published_course: bool = False
    published_course_count: int = 0
    dna_threshold: int = 80
    has_gaps: bool = False
    coach_tips: list[str] = []
    worst_area: Optional[DnaAreaRowResponse] = None


class ModuleDropoffRow(BaseModel):
    module_id: str
    title: str
    order: int = 0
    started: int = 0
    passed: int = 0
    dropoff_pct: Optional[float] = None


class ModuleTimeOutlierRow(BaseModel):
    module_id: str
    title: str
    avg_minutes: float
    expected_minutes: float
    ratio: float


class CoursesSectionResponse(BaseModel):
    courses: list[CourseOptionRow] = []
    summary: CourseSummaryResponse
    lessons: list[LessonCardRow] = []
    rep_rows: list[RepCourseRowResponse] = []
    section_insight: AdminSectionInsightResponse
    range_days: int = 30
    # Enrollment roster / heatmap pass rates are current-state; time + attempts
    # metrics respect the selected analytics window when start/end are passed.
    dropoff_by_module: list[ModuleDropoffRow] = []
    time_outliers: list[ModuleTimeOutlierRow] = []


class DnaHealthBucket(BaseModel):
    label: str
    count: int = 0


class OnboardingDurationBucket(BaseModel):
    label: str
    count: int = 0


class OnboardingTimingResponse(BaseModel):
    """Time from onboarding start to workspace-ready (or still in progress)."""

    current_org_days: Optional[int] = None
    current_org_completed: bool = False
    current_org_status: str = "not_started"  # not_started | in_progress | completed
    median_days: Optional[float] = None
    sample_size: int = 0
    distribution: list[OnboardingDurationBucket] = []
    scope: str = "current_org"  # current_org | platform


class OnboardingJourneyStep(BaseModel):
    """One stage in the org setup → first-practice journey."""

    id: str
    label: str
    status: str = "pending"  # completed | current | in_progress | pending
    completed_at: Optional[datetime] = None
    detail: Optional[str] = None


class OnboardingJourneyResponse(BaseModel):
    steps: list[OnboardingJourneyStep] = []
    current_step_id: Optional[str] = None
    complete: bool = False
    started_at: Optional[datetime] = None
    ready_at: Optional[datetime] = None
    duration_days: Optional[int] = None
    dna_source: Optional[str] = None


class OnboardingTeamSetupResponse(BaseModel):
    """Rep + integration signals for team readiness and setup checklist."""

    invites_sent: int = 0
    invites_accepted: int = 0
    enrolled_count: int = 0
    active_count: int = 0
    reps_started: int = 0
    reps_completed_module: int = 0
    course_status: Optional[str] = None  # none | draft | published
    course_title: Optional[str] = None
    connected_crms: int = 0
    crm_providers: list[str] = []
    connected_workspaces: int = 0
    workspace_providers: list[str] = []
    domain_verified: Optional[bool] = None


class DnaQualityAreaRow(BaseModel):
    key: str
    label: str
    completeness_pct: int = 0
    quality_pct: int = 0
    quality_label: str = "Thin"  # Detailed | Basic | Thin
    detail: str = ""
    metrics: dict = {}


class DnaFixNextItem(BaseModel):
    area: str
    kind: str = "quality"  # quality | completeness
    priority: int = 1
    title: str
    detail: str


class DnaQualityResponse(BaseModel):
    areas: list[DnaQualityAreaRow] = []
    fix_next: list[DnaFixNextItem] = []


class DnaCoverageAreaRow(BaseModel):
    key: str
    label: str
    dna_items: int = 0
    courses: int = 0
    scenarios: int = 0
    voice_prompts: int = 0
    unused_items: Optional[int] = None


class DnaCoverageResponse(BaseModel):
    areas: list[DnaCoverageAreaRow] = []
    highlights: list[str] = []
    field_level_provenance: bool = False
    notes: str = ""


class DnaFreshnessAreaRow(BaseModel):
    key: str
    label: str
    last_updated_at: Optional[datetime] = None
    days_since_update: Optional[int] = None
    source: str = "Manual edit"
    stale_status: str = "unknown"  # fresh | may_be_outdated | likely_stale | unknown


class DnaFreshnessResponse(BaseModel):
    areas: list[DnaFreshnessAreaRow] = []
    overall_updated_at: Optional[datetime] = None
    dna_built_at: Optional[datetime] = None
    crm_enrichment_at: Optional[datetime] = None
    latest_source_file_at: Optional[datetime] = None
    field_level_tracking: bool = False
    notes: str = ""


class DnaPerformanceAreaRow(BaseModel):
    key: str
    label: str
    dna_score: int = 0
    quality_pct: int = 0
    completeness_pct: int = 0
    team_avg_score: Optional[float] = None
    session_count: int = 0
    status: str = "no_practice"
    status_label: str = "No practice yet"


class DnaPerformanceResponse(BaseModel):
    areas: list[DnaPerformanceAreaRow] = []
    mismatches: list[str] = []
    notes: str = ""


class OnboardingSectionResponse(BaseModel):
    gaps: Optional[dict] = None
    readiness: Optional[dict] = None
    summary: DnaSummaryResponse
    areas: list[DnaAreaRowResponse] = []
    gap_rows: list[DnaGapRowResponse] = []
    section_insight: AdminSectionInsightResponse
    # Area score histogram for this org. Peer org overall DNA when platform scope.
    dna_health_distribution: list[DnaHealthBucket] = []
    peer_org_dna_distribution: list[DnaHealthBucket] = []
    onboarding_timing: Optional[OnboardingTimingResponse] = None
    journey: Optional[OnboardingJourneyResponse] = None
    team_setup: Optional[OnboardingTeamSetupResponse] = None
    dna_quality: Optional[DnaQualityResponse] = None
    dna_coverage: Optional[DnaCoverageResponse] = None
    dna_freshness: Optional[DnaFreshnessResponse] = None


# --- Team Results (Phase 1): "is the team getting better / who needs attention" ---


class TeamResultsTrendPoint(BaseModel):
    date: str
    avg_score: Optional[float] = None
    call_count: int = 0


class TeamResultsTrendResponse(BaseModel):
    current_avg_score: Optional[float] = None
    prior_avg_score: Optional[float] = None
    delta: Optional[float] = None
    current_call_volume: int = 0
    prior_call_volume: int = 0
    # False when there were no sessions at all in the prior window — the frontend should
    # say so in plain text rather than rendering a misleading 0-vs-current comparison.
    has_prior_data: bool = False
    series: list[TeamResultsTrendPoint] = []


class TeamResultsPersonRow(BaseModel):
    user_id: str
    full_name: str
    avg_score: Optional[float] = None
    score_delta: Optional[float] = None
    practice_call_count: int = 0
    last_practice_at: Optional[str] = None
    course_progress_percent: int = 0
    # Derived label, not a stored DB field — see _readiness() in team_results_analytics.py.
    readiness_label: str = "Not started"
    readiness_detail: Optional[str] = None
    weakest_skill: Optional[str] = None
    weakest_skill_score: Optional[float] = None
    real_call_count: int = 0


class TeamResultsSkillCell(BaseModel):
    avg_score: Optional[float] = None
    session_count: int = 0


class TeamResultsSkillRow(BaseModel):
    user_id: str
    full_name: str
    overall: TeamResultsSkillCell = TeamResultsSkillCell()
    objection_handling: TeamResultsSkillCell = TeamResultsSkillCell()
    tonality: TeamResultsSkillCell = TeamResultsSkillCell()
    pacing: TeamResultsSkillCell = TeamResultsSkillCell()


class TeamResultsSkillsResponse(BaseModel):
    rows: list[TeamResultsSkillRow] = []
    team_average: Optional[TeamResultsSkillRow] = None


class TeamResultsResponse(BaseModel):
    trend: TeamResultsTrendResponse
    people: list[TeamResultsPersonRow] = []
    skills: TeamResultsSkillsResponse
    range_days: int = 30
    dna_performance: Optional[DnaPerformanceResponse] = None
