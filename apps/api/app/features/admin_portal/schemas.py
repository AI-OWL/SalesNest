"""Request and response shapes for /api/admin."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

SkillKey = Literal["discovery", "listening", "value", "objection_handling", "closing"]
Visibility = Literal["all_data", "team_only", "personal_only"]
TeamRole = Literal["member", "lead", "manager"]
Privacy = Literal["private", "public"]
Difficulty = Literal["easy", "medium", "hard"]
Language = Literal["en", "es", "fr", "de", "pt", "it", "hi", "ja"]
Source = Literal["all", "practice", "real"]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Tag = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
CallType = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=60)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Score = Annotated[int, Field(ge=0, le=100)]


class In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class OkOut(BaseModel):
    ok: bool = True


class OptionOut(BaseModel):
    id: str
    label: str


class ContextOut(BaseModel):
    org_id: UUID
    org_name: str
    user_id: UUID
    visibility: Visibility
    teams: list[OptionOut]
    reps: list[OptionOut]
    skills: list[OptionOut]
    languages: list[OptionOut]
    call_types: list[str]
    channels: list[str]
    ai_enabled: bool


# --- settings ---


class Defaults(In):
    pass_score: Score = 70
    concern_score: Score = 60
    default_due_days: int = Field(7, ge=1, le=90)


class RoutingRules(In):
    min_duration_seconds: int = Field(0, ge=0, le=3600)
    excluded_channels: list[Tag] = Field([], max_length=20)


class PrivacyRules(In):
    hide_client_names: bool = False
    # Calls older than this drop out of admin portal views. Source records are kept.
    retention_days: Optional[int] = Field(None, ge=7, le=3650)


class Guideline(In):
    text: Line
    source: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]] = (
        None  # document it was extracted from; None when typed
    )


# Every rule rides in each live call prompt, so the list stays short.
Guidelines = Annotated[list[Guideline], Field(max_length=30)]


class RoleplaySettings(In):
    default_privacy: Privacy = "private"
    default_language: Language = "en"
    enabled_languages: list[Language] = Field(["en"], min_length=1)
    multi_party_enabled: bool = True
    screen_aware_enabled: bool = True
    guidelines: Guidelines = []  # written only through /roleplay/guidelines

    @model_validator(mode="after")
    def _default_enabled(self):
        if self.default_language not in self.enabled_languages:
            raise ValueError("The default language must be one of the enabled languages")
        return self


class DrillTrigger(In):
    skill_id: SkillKey
    below: Score = 50
    enabled: bool = True


CrmSource = Literal[
    "summary", "outcome", "overall", "objections", "client_name", "occurred_at", "weakest_skill"
]


class CrmRule(In):
    source: CrmSource
    target_field: Name
    enabled: bool = True


class AutomationRules(In):
    drill_triggers: list[DrillTrigger] = Field([], max_length=5)
    crm_rules: list[CrmRule] = Field([], max_length=20)
    auto_briefs: bool = False
    brief_lead_hours: int = Field(24, ge=1, le=72)


ReportColumn = Literal[
    "occurred_at",
    "rep_name",
    "source",
    "title",
    "call_type",
    "duration_seconds",
    "overall",
    "passed",
    "discovery",
    "listening",
    "value",
    "objection_handling",
    "closing",
    "objections",
]


class SavedReport(In):
    name: Name
    columns: list[ReportColumn] = Field(min_length=1, max_length=14)
    source: Source = "all"
    call_type: Optional[CallType] = None
    team_id: Optional[UUID] = None
    days: int = Field(30, ge=1, le=365)


class SettingsUpdate(In):
    defaults: Optional[Defaults] = None
    routing_rules: Optional[RoutingRules] = None
    privacy_rules: Optional[PrivacyRules] = None
    roleplay_settings: Optional[RoleplaySettings] = None
    automation_rules: Optional[AutomationRules] = None
    saved_reports: Optional[list[SavedReport]] = Field(None, max_length=30)


class SettingsOut(BaseModel):
    defaults: Defaults = Defaults()
    routing_rules: RoutingRules = RoutingRules()
    privacy_rules: PrivacyRules = PrivacyRules()
    roleplay_settings: RoleplaySettings = RoleplaySettings()
    automation_rules: AutomationRules = AutomationRules()
    saved_reports: list[SavedReport] = []
    updated_at: Optional[datetime] = None


# --- coaching & reports ---


class MomentOut(BaseModel):
    id: str
    kind: Literal["intervene", "reinforce"]
    rep_id: UUID
    rep_name: str
    source: Literal["practice", "real"]
    activity_id: UUID
    captured: bool = False
    title: Optional[str] = None
    label: str
    quote: Optional[str] = None
    note: Optional[str] = None
    score: Optional[int] = None
    skill_id: Optional[SkillKey] = None
    occurred_at: datetime


class CoachingOut(BaseModel):
    pass_score: int
    moments: list[MomentOut]


class ActivityOut(BaseModel):
    id: UUID
    source: Literal["practice", "real"]
    rep_id: UUID
    rep_name: str
    title: Optional[str] = None
    call_type: str
    occurred_at: datetime
    duration_seconds: Optional[int] = None
    overall: Optional[int] = None
    passed: Optional[bool] = None
    captured: bool = False


class ReportOut(BaseModel):
    total: int
    rows: list[ActivityOut]


CallIds = Annotated[list[UUID], Field(max_length=50)]


class PlaylistCreate(In):
    name: Name
    description: Optional[str] = Field(None, max_length=500)
    call_ids: CallIds = []


class PlaylistUpdate(In):
    name: Optional[Name] = None
    description: Optional[str] = Field(None, max_length=500)
    call_ids: Optional[CallIds] = None


class PlaylistOut(BaseModel):
    id: UUID
    name: str
    description: Optional[str] = None
    calls: list[ActivityOut]
    editable: bool
    updated_at: datetime


# --- bots & assignments ---


class PersonaConfig(In):
    persona_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    job_title: str = Field("", max_length=120)
    company: str = Field("", max_length=120)
    disc_type: Literal["D", "I", "S", "C"] = "I"
    tone: str = Field("", max_length=300)
    situation: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=10, max_length=3000)
    ]
    goal: str = Field("", max_length=500)
    what_you_sell: str = Field("", max_length=500)
    opening_line: str = Field("", max_length=400)
    objections: list[Line] = Field([], max_length=8)
    stakeholders: list[Line] = Field([], max_length=4)
    screen_context: str = Field("", max_length=1000)


class BotCreate(In):
    name: Name
    description: Optional[str] = Field(None, max_length=1000)
    call_type: Optional[CallType] = None
    difficulty: Difficulty = "medium"
    privacy_mode: Optional[Privacy] = None  # workspace default when omitted
    language: Optional[Language] = None
    persona_config: PersonaConfig
    grounding_doc_ids: list[str] = Field([], max_length=5)
    pack_name: Optional[str] = Field(None, max_length=80)
    parent_bot_id: Optional[UUID] = None


class BotUpdate(In):
    name: Optional[Name] = None
    description: Optional[str] = Field(None, max_length=1000)
    call_type: Optional[CallType] = None
    difficulty: Optional[Difficulty] = None
    privacy_mode: Optional[Privacy] = None
    language: Optional[Language] = None
    persona_config: Optional[PersonaConfig] = None
    grounding_doc_ids: Optional[list[str]] = Field(None, max_length=5)
    pack_name: Optional[str] = Field(None, max_length=80)


class BotOut(BaseModel):
    id: UUID
    name: str
    description: Optional[str] = None
    call_type: Optional[str] = None
    difficulty: Difficulty
    privacy_mode: Privacy
    language: str
    persona_config: PersonaConfig
    grounding_doc_ids: list[str]
    pack_name: Optional[str] = None
    parent_bot_id: Optional[UUID] = None
    scenario_id: Optional[UUID] = None
    created_by_name: Optional[str] = None
    is_mine: bool
    sessions: int = 0
    avg_score: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class AssignmentCreate(In):
    bot_id: Optional[UUID] = None
    skill_id: Optional[SkillKey] = None
    rep_ids: list[UUID] = Field([], max_length=500)
    team_id: Optional[UUID] = None
    source_type: Literal["manual", "coaching_moment", "kota"] = "manual"
    due_at: Optional[datetime] = None
    note: Optional[str] = Field(None, max_length=500)

    @model_validator(mode="after")
    def _one_target(self):
        if (self.bot_id is None) == (self.skill_id is None):
            raise ValueError("Choose either a bot or a skill")
        if not self.rep_ids and not self.team_id:
            raise ValueError("Choose at least one rep or a team")
        return self


class AssignmentUpdate(In):
    status: Literal["completed", "cancelled"]


class AssignmentOut(BaseModel):
    id: UUID
    rep_id: UUID
    rep_name: str
    title: str
    bot_id: Optional[UUID] = None
    skill_id: Optional[SkillKey] = None
    team_name: Optional[str] = None
    source_type: str
    status: Literal["assigned", "overdue", "completed", "cancelled"]
    note: Optional[str] = None
    due_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime
    editable: bool = True


class AssignmentBatchOut(BaseModel):
    created: list[AssignmentOut]
    skipped: int


# --- scorecards ---


class CriterionIn(In):
    name: Name
    description: Optional[str] = Field(None, max_length=1000)
    weight: float = Field(1, ge=0.1, le=100)
    tags: list[Tag] = Field([], max_length=10)
    skill_key: Optional[SkillKey] = None


class CriterionOut(CriterionIn):
    id: UUID


class ScorecardCreate(In):
    name: Name
    description: Optional[str] = Field(None, max_length=1000)
    call_type: Optional[CallType] = None
    tags: list[Tag] = Field([], max_length=10)
    pass_score: Score = 70
    is_active: bool = True
    criteria: list[CriterionIn] = Field(min_length=1, max_length=25)


class ScorecardUpdate(In):
    name: Optional[Name] = None
    description: Optional[str] = Field(None, max_length=1000)
    call_type: Optional[CallType] = None
    tags: Optional[list[Tag]] = Field(None, max_length=10)
    pass_score: Optional[Score] = None
    is_active: Optional[bool] = None
    criteria: Optional[list[CriterionIn]] = Field(None, min_length=1, max_length=25)


class ScorecardOut(BaseModel):
    id: UUID
    name: str
    description: Optional[str] = None
    call_type: Optional[str] = None
    tags: list[str]
    pass_score: int
    is_active: bool
    criteria: list[CriterionOut]
    created_at: datetime
    updated_at: datetime


class ScorecardTestIn(In):
    activity_id: UUID


class CriterionGrade(BaseModel):
    """OpenAI output."""

    index: int
    score: Optional[int]
    evidence: str
    rationale: str


class ScorecardGrade(BaseModel):
    criteria: list[CriterionGrade]
    summary: str


class CriterionResultOut(BaseModel):
    criterion_id: UUID
    name: str
    weight: float
    score: Optional[int] = None
    evidence: str = ""
    rationale: str = ""


class ScorecardTestOut(BaseModel):
    activity_id: UUID
    overall: Optional[int] = None
    passed: Optional[bool] = None
    summary: str
    criteria: list[CriterionResultOut]
    model: str


# --- roleplay guidelines ---


class GuidelinesUpdate(In):
    guidelines: Guidelines


class GuidelineItemIn(In):
    tool: str = Field(max_length=40)
    id: str = Field(min_length=1, max_length=500)


class GuidelineSourceIn(In):
    """Knowledge base documents, items in a connected app, or a public link."""

    source: Literal["knowledge", "connector", "link"]
    ids: list[Annotated[str, StringConstraints(min_length=1, max_length=64)]] = Field(
        [], max_length=5
    )
    app: Optional[str] = Field(None, max_length=50)
    items: list[GuidelineItemIn] = Field([], max_length=5)
    url: Optional[Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]] = None

    @model_validator(mode="after")
    def _target(self):
        if self.source == "link" and not self.url:
            raise ValueError("Paste a link")
        if (self.source == "knowledge" and not self.ids) or (
            self.source == "connector" and not (self.app and self.items)
        ):
            raise ValueError("Choose at least one document")
        return self


class ExtractedGuideline(BaseModel):
    text: str
    document: int


class GuidelineExtraction(BaseModel):
    """OpenAI output."""

    guidelines: list[ExtractedGuideline]


# --- documents, audit, visibility ---


class DocumentOut(BaseModel):
    id: str
    title: str


class KnowledgeOut(DocumentOut):
    kind: str
    chars: int
    pages: int
    created_at: datetime
    added_by: Optional[str] = None
    removable: bool
    status: Literal[
        "unprocessed", "queued", "reading", "indexing", "extracting", "ready", "partial", "failed"
    ]
    progress: int
    error: Optional[str] = None
    warning: Optional[str] = None
    fact_count: int


class KnowledgeFact(BaseModel):
    key: str
    label: str
    group: str
    values: list[str]
    confidence: float
    pages: list[int]


class KnowledgeDetailOut(KnowledgeOut):
    content: str
    truncated: bool
    facts: list[KnowledgeFact]
    embedded: bool
    retryable: bool


class KnowledgeFormatsOut(BaseModel):
    types: list[str]
    max_mb: int


class NoteIn(In):
    title: Name
    text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=10, max_length=100_000)
    ]


class AuditLogOut(BaseModel):
    id: UUID
    action: str
    summary: str
    actor_name: Optional[str] = None
    created_at: datetime


class GuidelinesOut(BaseModel):
    guidelines: list[Guideline]
    changes: list[AuditLogOut] = []


class MembershipOut(BaseModel):
    id: UUID
    team_id: UUID
    team_name: str
    user_id: UUID
    name: str
    workspace_role: str
    role: TeamRole
    visibility_scope: Visibility


class MembershipUpdate(In):
    role: Optional[TeamRole] = None
    visibility_scope: Optional[Visibility] = None


class ManagerCreate(In):
    team_id: UUID
    user_id: UUID
    visibility_scope: Visibility = "team_only"


class VisibilityOut(BaseModel):
    admins: list[OptionOut]
    memberships: list[MembershipOut]


# --- crm preview ---


class CrmFieldOut(BaseModel):
    target_field: str
    value: Optional[str] = None


class CrmPreviewOut(BaseModel):
    call_id: UUID
    label: str
    occurred_at: datetime
    fields: list[CrmFieldOut]


class CrmOut(BaseModel):
    window_days: int
    analyzed: int
    crm_preview: list[CrmPreviewOut]


# --- calendar ---


class BriefShape(BaseModel):
    """OpenAI output."""

    summary: str
    talking_points: list[str]
    questions: list[str]
    risks: list[str]


class BriefOut(BriefShape):
    id: UUID
    event_id: str
    meeting_title: str
    meeting_at: datetime
    related_calls: int = 0
    created_at: datetime


class BriefCreate(In):
    event_id: str = Field(min_length=1, max_length=512)


# --- kota ---


class KotaChatIn(In):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    thread_id: Optional[UUID] = None
    mode: Literal["ask", "create"] = "ask"


class DraftCriterion(BaseModel):
    name: str
    description: str
    weight: int
    skill_key: Optional[SkillKey]


class KotaDraft(BaseModel):
    """OpenAI output for Creation Assist."""

    kind: Literal["bot", "scorecard"]
    name: str
    description: str
    call_type: str
    persona_name: str
    job_title: str
    situation: str
    goal: str
    objections: list[str]
    criteria: list[DraftCriterion]


class KotaAnswer(BaseModel):
    answer: str
    sources: list[str]


class KotaCreateAnswer(KotaAnswer):
    draft: Optional[KotaDraft]


class KotaMessageOut(BaseModel):
    id: UUID
    role: Literal["user", "assistant"]
    content: str
    sources: list[str] = []
    draft: Optional[KotaDraft] = None
    created_at: datetime


class KotaThreadOut(BaseModel):
    id: UUID
    title: str
    mode: Literal["ask", "create"]
    is_shared: bool
    is_mine: bool
    owner_name: Optional[str] = None
    updated_at: datetime


class KotaThreadDetailOut(KotaThreadOut):
    messages: list[KotaMessageOut]


class KotaThreadUpdate(In):
    is_shared: Optional[bool] = None
    title: Optional[Name] = None


class AutomationCreate(In):
    name: Name
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=2000)]
    cadence: Literal["daily", "weekly"] = "weekly"


class AutomationUpdate(In):
    enabled: bool


class AutomationOut(BaseModel):
    id: UUID
    name: str
    prompt: str
    cadence: Literal["daily", "weekly"]
    enabled: bool
    thread_id: Optional[UUID] = None
    next_run_at: datetime
    last_run_at: Optional[datetime] = None
    last_error: Optional[str] = None
