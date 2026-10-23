"""
Hatch Admin Monitoring Schemas - Pydantic DTOs for rep progress monitoring
"""

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel

from app.features.hatch_admin.admin_analytics_schemas import (
    AdminSectionInsightResponse,
    ConnectionHealthBucket,
    CrmSyncSummaryResponse,
    ManagerBriefResponse,
    VoiceSummaryResponse,
)


class ModuleProgressSummary(BaseModel):
    module_id: UUID
    module_title: str
    order_index: int
    status: str
    blocks_completed: int = 0
    blocks_total: int = 0
    milestone_call_passed: Optional[bool] = None
    milestone_call_score: Optional[float] = None
    assessment_quiz_passed: Optional[bool] = None
    assessment_quiz_score: Optional[float] = None
    assessment_quiz_attempts: int = 0
    time_spent_seconds: int = 0
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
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
    # Modules newly completed on this calendar day (not cumulative).
    new_completions: int = 0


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
    # Course grouping — already on HatchModule / enrollment; omitted historically.
    course_id: Optional[str] = None
    course_title: Optional[str] = None
    order_index: Optional[int] = None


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
    range_days: int = 30
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    manager_brief: Optional[ManagerBriefResponse] = None
    section_insight: Optional[AdminSectionInsightResponse] = None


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
    range_days: int = 30
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class MemberVoiceSessionRow(BaseModel):
    """Training Hub voice practice + report-card snapshot for one rep."""

    session_id: str
    title: str
    persona_name: Optional[str] = None
    started_at: Optional[str] = None
    duration_seconds: int = 0
    status: str = "completed"
    overall_score: Optional[int] = None
    grade: Optional[str] = None
    headline: Optional[str] = None
    summary: Optional[str] = None
    tonality: Optional[int] = None
    pacing: Optional[int] = None
    objection_handling: Optional[int] = None
    talk_listen: Optional[int] = None
    strengths: list[str] = []
    improvements: list[str] = []


class MemberAnalyticsSliceResponse(BaseModel):
    """Member drill-down without reloading the full team overview."""

    detail: Optional[RepDetailedProgress] = None
    sessions: list[RepSkillSessionRow] = []
    voice_sessions: list[MemberVoiceSessionRow] = []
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


class VoiceLiveDayPoint(BaseModel):
    date: str
    sessions: int = 0
    avg_score: Optional[float] = None


class VoiceScoreBand(BaseModel):
    label: str
    count: int = 0


class VoiceSkillGap(BaseModel):
    label: str
    avg_score: Optional[float] = None
    sample_count: int = 0


class VoiceSkillTrendPoint(BaseModel):
    """Weekly (or period) org avg for one skill — sparklines / trajectory."""

    period: str  # ISO date (week start)
    avg_score: Optional[float] = None
    sample_count: int = 0


class VoiceSkillRepScore(BaseModel):
    """One rep's score on a skill for drill-down."""

    user_id: str
    full_name: Optional[str] = None
    score: Optional[float] = None
    sample_count: int = 0
    last_practiced_at: Optional[datetime] = None


class VoiceSkillCommandRow(BaseModel):
    """Actionable skill gap for the Coaching tab."""

    label: str
    avg_score: Optional[float] = None
    sample_count: int = 0
    session_count: int = 0
    scored_rep_count: int = 0
    weak_rep_count: int = 0
    trajectory: str = "unknown"  # improving | declining | flat | unknown
    score_delta: Optional[float] = None
    trend: list[VoiceSkillTrendPoint] = []
    recommended_action: Optional[str] = None
    # Hatch module completion % for this skill category (format→skill heuristic).
    # Null until enrollment progress is joined — see voice_coaching_aggregations.
    training_completion_pct: Optional[float] = None
    training_completion_label: Optional[str] = None
    reps: list[VoiceSkillRepScore] = []


class VoiceCoachableMoment(BaseModel):
    """Moment-level miss/tip from session_report_cards.highlights_json."""

    user_id: str
    full_name: Optional[str] = None
    label: str
    moment_type: str = "miss"  # win | miss | tip
    quote: Optional[str] = None
    coaching_note: Optional[str] = None
    timestamp_seconds: Optional[int] = None
    session_id: Optional[str] = None
    practiced_at: Optional[datetime] = None


class VoiceCoachingPriorityRow(BaseModel):
    """Ranked coaching candidate for the command center."""

    user_id: str
    full_name: Optional[str] = None
    urgency: str = "neutral"  # red | amber | neutral
    why: str
    suggested_action: str
    avg_score: Optional[float] = None
    weakest_skill: Optional[str] = None
    weakest_score: Optional[float] = None
    days_since_last_scored: Optional[int] = None
    last_scored_at: Optional[datetime] = None
    filter_tags: list[str] = []  # below_60 | declining | idle | unscored
    severity: int = 0
    moments: list[VoiceCoachableMoment] = []


class VoiceCoachingEffectivenessRow(BaseModel):
    """Before/after score around a practice/coaching proxy touchpoint."""

    user_id: str
    full_name: Optional[str] = None
    skill_label: Optional[str] = None
    before_score: Optional[float] = None
    after_score: Optional[float] = None
    delta: Optional[float] = None
    touchpoint_at: Optional[datetime] = None
    improved: bool = False
    stalled: bool = False
    detail: str


class VoiceCoachingFilterTile(BaseModel):
    id: str  # below_60 | declining | idle | unscored
    label: str
    count: int = 0
    hint: str = ""
    people: list[str] = []  # first names for tile preview


class VoiceCoachingCommand(BaseModel):
    """Coaching-tab command center payload (priority + effectiveness + skills)."""

    filter_tiles: list[VoiceCoachingFilterTile] = []
    priority_queue: list[VoiceCoachingPriorityRow] = []
    effectiveness: list[VoiceCoachingEffectivenessRow] = []
    skill_command: list[VoiceSkillCommandRow] = []


class VoiceFocusTheme(BaseModel):
    label: str
    count: int = 0


class VoiceAssignedScenarioRow(BaseModel):
    scenario_id: str
    scenario_title: str
    user_id: str
    full_name: Optional[str] = None
    session_count: int = 0
    completed_sessions: int = 0
    abandoned_sessions: int = 0
    best_score: Optional[float] = None
    avg_score: Optional[float] = None
    last_practiced_at: Optional[datetime] = None
    status: str = "not_started"  # not_started | in_progress | completed


class VoiceLiveRepRow(BaseModel):
    user_id: str
    full_name: Optional[str] = None
    session_count: int = 0
    completed_sessions: int = 0
    in_progress_sessions: int = 0
    abandoned_sessions: int = 0
    dropped_sessions: int = 0
    dropped_rate_pct: Optional[float] = None
    scored_sessions: int = 0
    voice_sessions: int = 0
    text_sessions: int = 0
    avg_score: Optional[float] = None
    weakest_skill: Optional[str] = None
    weakest_score: Optional[float] = None
    score_bands: list[VoiceScoreBand] = []
    skill_gaps: list[VoiceSkillGap] = []
    focus_themes: list[VoiceFocusTheme] = []
    volume_over_time: list[VoiceLiveDayPoint] = []


class AnalyticsConversationRow(BaseModel):
    """One practice conversation a manager can open from an analytics report."""

    session_id: str
    rep_name: Optional[str] = None
    title: str = "Practice"
    prospect_name: Optional[str] = None
    practiced_at: Optional[datetime] = None
    score: Optional[float] = None
    why: str = ""
    improve: str = ""


class VoiceDeliveryParam(BaseModel):
    """One Skill (A) or Style (B) delivery parameter for Training Hub analytics."""

    key: str
    label: str
    category: str
    track: str = "skill"  # skill | style
    captures: str = ""
    value: Optional[float] = None
    value_kind: str = "score"  # score | rate | count | wpm | seconds
    sample_count: int = 0
    threshold: Optional[float] = None
    status: Optional[str] = None  # good | watch | flag


class VoiceDeliveryCategory(BaseModel):
    id: str
    title: str
    params: list[VoiceDeliveryParam] = []


class VoiceDeliveryRepSlice(BaseModel):
    user_id: str
    full_name: Optional[str] = None
    skill_score: Optional[float] = None
    skills: list[VoiceDeliveryParam] = []
    styles: list[VoiceDeliveryParam] = []
    audio_scores: dict[str, float] = {}
    categories: list[VoiceDeliveryCategory] = []


class VoiceDeliveryAnalytics(BaseModel):
    """Org delivery practice: Track A skills vs Track B style (descriptive)."""

    sessions_with_audio: int = 0
    scored_sessions: int = 0
    skill_score: Optional[float] = None
    skill_event_counts: dict[str, int] = {}
    thresholds: dict[str, float] = {}
    categories: list[VoiceDeliveryCategory] = []
    per_rep: list[VoiceDeliveryRepSlice] = []


class VoiceLiveAnalyticsResponse(BaseModel):
    """Org-scoped training-hub practice snapshot. No live-call capture. No VAD/latency."""

    practice_sessions: int = 0
    completed_sessions: int = 0
    in_progress_sessions: int = 0
    abandoned_sessions: int = 0
    dropped_sessions: int = 0
    dropped_rate_pct: Optional[float] = None
    voice_sessions: int = 0
    text_sessions: int = 0
    scored_sessions: int = 0
    avg_session_score: Optional[float] = None
    avg_duration_seconds: Optional[int] = None
    needs_coaching_reps: int = 0
    weakest_skill: Optional[str] = None
    weakest_skill_score: Optional[float] = None
    score_bands: list[VoiceScoreBand] = []
    skill_gaps: list[VoiceSkillGap] = []
    focus_themes: list[VoiceFocusTheme] = []
    volume_over_time: list[VoiceLiveDayPoint] = []
    # Alias of volume_over_time for score-trend charts (same points; avg_score when scored).
    score_trend_over_time: list[VoiceLiveDayPoint] = []
    per_rep: list[VoiceLiveRepRow] = []
    assigned_scenarios: list[VoiceAssignedScenarioRow] = []
    coaching_command: Optional[VoiceCoachingCommand] = None
    recent_conversations: list[AnalyticsConversationRow] = []
    voice_delivery: Optional[VoiceDeliveryAnalytics] = None
    range_days: int = 30
    summary: Optional[VoiceSummaryResponse] = None
    section_insight: Optional[AdminSectionInsightResponse] = None


class LeadsDayPoint(BaseModel):
    date: str
    count: int = 0


class LeadsSourceBar(BaseModel):
    source: str
    count: int = 0


class SyncRunsDayPoint(BaseModel):
    date: str
    runs: int = 0
    failures: int = 0
    events_ingested: int = 0
    failure_rate_pct: Optional[float] = None
    success_rate_pct: Optional[float] = None


class IntegrationConnectionRow(BaseModel):
    kind: str  # crm | workspace
    provider: str
    status: str
    last_sync_at: Optional[datetime] = None
    last_sync_status: Optional[str] = None
    last_sync_error: Optional[str] = None
    last_sync_deals_count: Optional[int] = None
    last_sync_objections_count: Optional[int] = None


class CrmSyncHistoryRow(BaseModel):
    """One sync attempt for the Sync history table (newest-first)."""

    occurred_at: datetime
    provider: str
    kind: str  # crm | workspace
    status: str  # success | failed | partial | running
    deals_pulled: Optional[int] = None
    objections_extracted: Optional[int] = None
    events_ingested: Optional[int] = None
    duration_seconds: Optional[int] = None


class CrmFieldObjectionRow(BaseModel):
    text: str
    frequency_label: str = "unknown"
    rank: int = 0
    scenario_exists: bool = False
    scenario_title: Optional[str] = None
    team_avg_score: Optional[float] = None
    gap_action: str = ""


class CrmLostStageRow(BaseModel):
    stage: str
    count: Optional[int] = None
    rank: int = 0


class CrmKnowledgeCategoryRow(BaseModel):
    category: str
    label: str
    event_count: int = 0
    last_ingested_at: Optional[datetime] = None


class CrmDnaFlowStage(BaseModel):
    id: str
    label: str
    count: int = 0
    populated: bool = False
    detail: str = ""


class CrmFieldIntelligence(BaseModel):
    """CRM → DNA → training coverage snapshot for admin Overview."""

    objections: list[CrmFieldObjectionRow] = []
    objections_source: str = "none"  # dna_profile | crm_enrichment | none
    lost_stages: list[CrmLostStageRow] = []
    stages_have_counts: bool = False
    knowledge: list[CrmKnowledgeCategoryRow] = []
    dna_flow: list[CrmDnaFlowStage] = []
    deals_analyzed: Optional[int] = None


class CrmIntegrationsAnalyticsResponse(BaseModel):
    connected_crms: int = 0
    connected_workspaces: int = 0
    deals_in_dna: int = 0
    objections_in_dna: int = 0
    sync_errors: int = 0
    sync_success_rate: Optional[float] = None
    sync_failure_rate: Optional[float] = None
    workspace_sync_runs: int = 0
    workspace_events_ingested: int = 0
    sync_runs_per_day: list[SyncRunsDayPoint] = []
    connections: list[IntegrationConnectionRow] = []
    sync_history: list[CrmSyncHistoryRow] = []
    range_days: int = 30
    sync_summary: Optional[CrmSyncSummaryResponse] = None
    connection_health: list[ConnectionHealthBucket] = []
    field_intelligence: Optional[CrmFieldIntelligence] = None
    section_insight: Optional[AdminSectionInsightResponse] = None


class RagJobsSummaryResponse(BaseModel):
    rag_jobs_this_month: int = 0


class ModuleTimeSpentRow(BaseModel):
    module_id: str
    module_title: str
    order_index: int = 0
    course_id: Optional[str] = None
    avg_seconds: float = 0.0
    longer_than_usual: bool = False


class ModuleTimeSpentResponse(BaseModel):
    modules: list[ModuleTimeSpentRow] = []
    org_avg_seconds: Optional[float] = None


class ModuleAttemptsToPassRow(BaseModel):
    module_id: str
    module_title: str
    order_index: int = 0
    course_id: Optional[str] = None
    avg_attempts: float = 0.0
    reps_who_passed: int = 0


class ModuleAttemptsToPassResponse(BaseModel):
    modules: list[ModuleAttemptsToPassRow] = []
