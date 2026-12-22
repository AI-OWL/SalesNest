"""Pydantic models for /api/company-dna."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, BeforeValidator, Field


def _clip(limit: int) -> BeforeValidator:
    return BeforeValidator(lambda v: v[:limit] if isinstance(v, str) else v)


# Wizard context grows with pasted docs and attachments; generation only reads the head,
# so long input is trimmed instead of failing the request with a 422.
BriefText = Annotated[str, _clip(16000)]
SourceText = Annotated[str, _clip(24000)]
GoalText = Annotated[str, _clip(8000)]


class IcpProfile(BaseModel):
    description: str = ""
    company_size: str = ""
    buyer_role: str = ""
    pain_points: List[str] = Field(default_factory=list)
    goals: List[str] = Field(default_factory=list)


class ObjectionItem(BaseModel):
    text: str = ""
    frequency: Literal["very_common", "common", "occasional"] = "occasional"
    ai_response: str = ""


class CompetitorItem(BaseModel):
    name: str = ""
    positioning: str = ""
    our_differentiator: str = ""
    intel_score: int = Field(default=0, ge=0, le=100)


class SourceFileItem(BaseModel):
    id: str
    name: str
    type: Literal["pdf", "doc", "call", "text", "url"]
    source: Literal["upload", "hubspot", "salesforce", "web"] = "upload"
    page_count: int = 0
    added_at: Optional[datetime] = None
    url: Optional[str] = None  # canonical href for type=url / source=web rows

    model_config = {"extra": "ignore"}


class HealthScores(BaseModel):
    overall: int = 0
    product: int = 0
    objections: int = 0
    competitors: int = 0
    icp: int = 0
    pricing: int = 0


class CompanyDnaWire(BaseModel):
    """Full DNA payload returned by GET/PATCH (workspace = organization)."""

    id: UUID
    workspace_id: UUID
    company_name: str
    industry: Optional[str] = None
    product_description: Optional[str] = None
    value_propositions: List[str] = Field(default_factory=list)
    icp: IcpProfile = Field(default_factory=IcpProfile)
    objections: List[ObjectionItem] = Field(default_factory=list)
    competitors: List[CompetitorItem] = Field(default_factory=list)
    pricing_context: Optional[str] = None
    deal_size_avg: Optional[int] = None
    sales_cycle_days: Optional[int] = None
    winning_patterns: Optional[str] = None
    call_recordings_summary: Optional[str] = None
    health_scores: HealthScores = Field(default_factory=HealthScores)
    source_files: List[Dict[str, Any]] = Field(default_factory=list)
    last_updated_at: datetime
    created_at: datetime
    # Module library: show banner when DNA newer than module generation
    dna_built_at: Optional[datetime] = None
    stale_draft_hint: bool = False
    modules_stale_count: int = 0
    crm_refresh_status: Optional[str] = None
    # Admin dashboard (LLM + heuristics, fingerprint-cached in ai_insights)
    admin_tagline: Optional[str] = None
    admin_highlights: List[str] = Field(default_factory=list)
    admin_gaps: List[str] = Field(default_factory=list)
    # Structured narrative from team onboarding (markdown-ish); also in ai_insights backup
    company_playbook: Optional[str] = None
    sales_methodology: Optional[str] = None
    # Structured answers copied from onboarding and uploaded documents.
    onboarding_blocks: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    onboarding_closing_notes: Optional[str] = None


class CompanyDnaPatch(BaseModel):
    company_name: Optional[str] = None
    industry: Optional[str] = None
    product_description: Optional[str] = None
    value_propositions: Optional[List[str]] = None
    icp: Optional[IcpProfile] = None
    objections: Optional[List[ObjectionItem]] = None
    competitors: Optional[List[CompetitorItem]] = None
    pricing_context: Optional[str] = None
    deal_size_avg: Optional[int] = None
    sales_cycle_days: Optional[int] = None
    winning_patterns: Optional[str] = None
    call_recordings_summary: Optional[str] = None
    source_files: Optional[List[Dict[str, Any]]] = None
    onboarding_blocks: Optional[Dict[str, Dict[str, Any]]] = None


class RefreshDnaFromCrmRequest(BaseModel):
    timeline_days: int = Field(90, ge=30, le=180)


class RefreshDnaFromCrmResponse(BaseModel):
    status: str
    timeline_days: int
    modules_marked_stale: int
    message: str


class RefreshDnaFromCrmStatusResponse(BaseModel):
    status: str = "not_started"
    timeline_days: int = 90
    modules_marked_stale: int = 0
    modules_stale_remaining: int = 0
    objections_found: int = 0
    deals_analyzed: int = 0
    updated_at: Optional[str] = None
    error: Optional[str] = None


class RegenerateJobResponse(BaseModel):
    job_id: str


class AnalyzeSectionDetail(BaseModel):
    """One detected/applied slice from document analysis (for admin feedback)."""

    section: str
    label: str
    snippet: str = ""
    written_to: str = ""
    card_id: str = ""
    card_label: str = ""
    applied: bool = False


class AnalyzeFileResponse(BaseModel):
    company_dna: CompanyDnaWire
    extracted_sections: List[str] = Field(default_factory=list)
    new_objections_found: int = 0
    new_competitors_found: int = 0
    section_details: List[AnalyzeSectionDetail] = Field(default_factory=list)
    uncategorized_note: Optional[str] = None


class AddTextBody(BaseModel):
    text: str = Field(..., min_length=1, max_length=50000)
    label: Optional[str] = Field(None, max_length=200)


class AddUrlBody(BaseModel):
    url: str = Field(..., min_length=8, max_length=2000)


class ModuleSuggestion(BaseModel):
    title: str
    reason: str
    category: str
    ready: bool
    blocker: Optional[str] = None


class LibraryLessonKeyPoint(BaseModel):
    id: str = Field(default="", max_length=160)
    text: str = Field(..., min_length=1, max_length=400)
    source: str = Field(default="", max_length=600)
    grounded: bool = False


class LibraryLessonPlan(BaseModel):
    """Planned learning sequence for one lesson (admin preview → generation)."""

    situation: str = Field(default="", max_length=1200)
    key_points: List[LibraryLessonKeyPoint] = Field(default_factory=list, max_length=8)
    guided_format: Literal["best_response", "diagnose", "next_step"] = "best_response"
    open_format: Literal["scenario_response", "free_response", "roleplay"] = "scenario_response"
    check_kinds: List[Literal["mcq", "true_false", "ranking"]] = Field(
        default_factory=list, max_length=3
    )


class LibraryCourseLessonOutline(BaseModel):
    title: str = ""
    type: Literal["voice_drill", "ai_scored", "reading"] = "voice_drill"
    duration_minutes: int = Field(default=8, ge=3, le=45)
    order: int = 0
    plan: Optional[LibraryLessonPlan] = None


class LibraryCourseModuleOutline(BaseModel):
    title: str
    description: str = ""
    lessons: List[LibraryCourseLessonOutline] = Field(default_factory=list)


class LibraryCourseGenResponse(BaseModel):
    course_title: str
    course_description: str = ""
    modules: List[LibraryCourseModuleOutline] = Field(default_factory=list)


class LibraryCourseSuggestDetailsRequest(BaseModel):
    course_name: str = Field(..., min_length=3, max_length=200)
    audience: str = Field(default="", max_length=200)
    difficulty: str = Field(default="standard", max_length=32)
    fill_goal: bool = True
    fill_expectations: bool = True
    source_context: BriefText = ""
    rag_session_id: Optional[str] = Field(default=None, max_length=200)


class LibraryCourseSuggestDetailsResponse(BaseModel):
    goal: str = ""
    expectations: str = ""
    selling_situations: List[str] = Field(default_factory=list)
    skill_focus: List[str] = Field(default_factory=list)
    topics: List[str] = Field(default_factory=list)


class LibraryCourseImproveFieldRequest(BaseModel):
    field: Literal["goal", "expectations", "notes"]
    text: str = Field(..., min_length=1, max_length=16000)
    course_name: str = Field(default="", max_length=200)
    audience: str = Field(default="", max_length=200)
    difficulty: str = Field(default="standard", max_length=32)
    practice_format: str = Field(default="", max_length=40)
    selling_situations: List[str] = Field(default_factory=list, max_length=12)
    skill_focus: List[str] = Field(default_factory=list, max_length=12)
    topics: List[str] = Field(default_factory=list, max_length=8)
    sibling_goal: str = Field(default="", max_length=2000)


class LibraryCourseImproveFieldResponse(BaseModel):
    improved: str
    field: Literal["goal", "expectations", "notes"]


class LibraryCoursePlanOutlineRequest(BaseModel):
    wizard_brief: BriefText = ""
    course_title: str = Field(default="", max_length=200)
    extract_goals: List[str] = Field(default_factory=list, max_length=12)
    audience: List[str] = Field(default_factory=list, max_length=4)
    outcome: GoalText = ""
    format: str = Field(default="mixed", max_length=40)
    audience_type: str = Field(default="", max_length=200)
    team: str = Field(default="", max_length=64)
    difficulty: str = Field(default="standard", max_length=32)
    expectations: GoalText = ""
    pasted_text: SourceText = ""
    num_modules: Optional[int] = Field(default=None, ge=1, le=16)
    lessons_per_module: Optional[int] = Field(default=None, ge=1, le=6)
    duration_per_lesson: Optional[int] = Field(default=None, ge=3, le=45)
    rag_session_id: Optional[str] = Field(default=None, max_length=128)


class LibraryCoursePlanOutlineResponse(BaseModel):
    course_title: str
    course_description: str = ""
    modules: List[LibraryCourseModuleOutline] = Field(default_factory=list)
    course_count: int = 1
    module_count: int = 0
    lesson_count: int = 0
    quiz_count: int = 0
    cert_count: int = 0
    expectations_echo: str = ""


class LibraryLessonPreviewRequest(BaseModel):
    """Approved outline → per-lesson plans the admin can edit before full generation."""

    modules: List[LibraryCourseModuleOutline] = Field(..., min_length=1, max_length=24)
    wizard_brief: BriefText = ""
    pasted_text: SourceText = ""
    rag_session_id: Optional[str] = Field(default=None, max_length=128)


class LibraryLessonPreviewResponse(BaseModel):
    modules: List[LibraryCourseModuleOutline] = Field(default_factory=list)
    grounded_key_points: int = 0
    total_key_points: int = 0


class LibraryCourseJobStartResponse(BaseModel):
    job_id: str
    course_id: str
    reused_draft: bool = False


class LibraryCourseJobStatusResponse(BaseModel):
    status: Literal["queued", "running", "complete", "failed"]
    progress_pct: int = 0
    current_step: int = 0
    step_label: Optional[str] = None
    error: Optional[str] = None
    course_id: Optional[str] = None
    module_count: Optional[int] = None
    modules_with_lessons: Optional[int] = None
    content_warning: Optional[str] = None


class LibraryHatchWizardMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=32000)


class LibraryHatchWizardStepRequest(BaseModel):
    messages: List[LibraryHatchWizardMessage] = Field(default_factory=list, max_length=48)
    document_excerpt: str = Field(default="", max_length=50000)
    mode: Literal["goals", "document"] = "goals"
    module_length: Literal["short", "standard", "deep"] = "standard"


class LibraryHatchWizardOptionItem(BaseModel):
    """One selectable row in Hatch (single / multi / subtopics)."""

    id: str = ""
    title: str = ""
    subtitle: str = ""
    recommended: bool = False


class LibraryHatchWizardStepResponse(BaseModel):
    sufficient: bool
    question: str = ""
    placeholder: str = ""
    suggested_replies: List[str] = Field(default_factory=list)
    assistant_message: str = ""
    generation_brief: str = ""
    # Rich questionnaire UI (dark app; keep strings concise).
    headline: str = ""
    subline: str = ""
    ui_kind: Literal[
        "free_text", "single_select", "multi_select", "subtopics", "scale", "interstitial"
    ] = "free_text"
    options: List[LibraryHatchWizardOptionItem] = Field(default_factory=list)
    min_selections: int = Field(default=1, ge=0, le=10)
    max_selections: int = Field(default=1, ge=1, le=10)
    scale_max: int = Field(default=5, ge=3, le=10)


class LibraryHatchWizardExtractResponse(BaseModel):
    excerpt: str = ""
    char_count: int = 0
    file_name: str = ""
    truncated: bool = False


ProfileStrengthDimension = Literal["product", "objections", "icp", "competitors", "pricing"]


class ProfileStrengthGapItem(BaseModel):
    dimension: ProfileStrengthDimension
    label: str
    score: int = Field(ge=0, le=100)
    weight_pct: int = Field(ge=0, le=100)
    potential_gain: int = Field(ge=0, le=100)
    missing: List[str] = Field(default_factory=list)


class ProfileStrengthGapsResponse(BaseModel):
    overall: int = Field(ge=0, le=100)
    remaining: int = Field(ge=0, le=100)
    health_scores: HealthScores
    gaps: List[ProfileStrengthGapItem] = Field(default_factory=list)
    coach_tips: List[str] = Field(default_factory=list)


class ProfileStrengthStepRequest(BaseModel):
    messages: List[LibraryHatchWizardMessage] = Field(default_factory=list, max_length=48)
    focus_dimension: Optional[ProfileStrengthDimension] = None


class ProfileStrengthStepResponse(BaseModel):
    complete: bool = False
    headline: str = ""
    subline: str = ""
    question: str = ""
    ui_kind: Literal["free_text", "single_select", "multi_select"] = "free_text"
    suggested_replies: List[str] = Field(default_factory=list)
    placeholder: str = ""
    assistant_message: str = ""
    applied_summary: str = ""
    overall: int = Field(default=0, ge=0, le=100)
    remaining: int = Field(default=0, ge=0, le=100)
    focus_dimension: ProfileStrengthDimension = "product"
    company_dna: Optional[CompanyDnaWire] = None


class OnboardingGapFillEvalRequest(BaseModel):
    field_id: str = Field(min_length=1, max_length=64)
    field_label: str = Field(min_length=1, max_length=200)
    submitted_content: str = Field(default="", max_length=16000)
    previous_pct: int = Field(default=0, ge=0, le=100)


class OnboardingGapFillEvalResponse(BaseModel):
    overall_pct: int = Field(ge=0, le=100)
    field_resolved: bool = False
    contribution_points: int = Field(default=0, ge=0, le=15)
    still_missing_for_courses: List[str] = Field(default_factory=list)
    brief_note: str = ""


class SectionUpdateBody(BaseModel):
    content: Any


def _coerce_icp(raw: Any) -> dict:
    if raw is None or raw == {}:
        return IcpProfile().model_dump()
    if isinstance(raw, dict):
        return IcpProfile.model_validate(raw).model_dump()
    return IcpProfile().model_dump()


def _coerce_objections(raw: Any) -> list:
    if not raw:
        return []
    if isinstance(raw, list):
        return [ObjectionItem.model_validate(x).model_dump() for x in raw if isinstance(x, dict)]
    return []


def _coerce_competitors(raw: Any) -> list:
    if not raw:
        return []
    if isinstance(raw, list):
        return [CompetitorItem.model_validate(x).model_dump() for x in raw if isinstance(x, dict)]
    return []


def _coerce_health(raw: Any) -> dict:
    if not raw or not isinstance(raw, dict):
        return HealthScores().model_dump()
    return HealthScores.model_validate({**HealthScores().model_dump(), **raw}).model_dump()


def _coerce_source_files(raw: Any) -> list:
    if not raw:
        return []
    out = []
    if isinstance(raw, list):
        for x in raw:
            if not isinstance(x, dict):
                continue
            try:
                item = SourceFileItem.model_validate(x)
                # JSON-serializable for JSONB (datetime → ISO strings)
                d = item.model_dump(mode="json")
                if d.get("added_at") is None:
                    d["added_at"] = datetime.now(timezone.utc).isoformat()
                out.append(d)
            except Exception:
                out.append(x)
    return out
