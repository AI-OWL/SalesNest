"""
Hatch Admin Schemas - Request/response models for Hatch admin configuration
"""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# --- Company Information ---


# --- AI Company Analyzer ---


class AnalyzeCompanyRequest(BaseModel):
    company_name: str = Field(..., min_length=1, max_length=255)
    website_url: Optional[str] = Field(None, max_length=512)
    product_description: Optional[str] = Field(None, max_length=8000)
    value_proposition: Optional[str] = Field(None, max_length=2000)
    document_text: Optional[str] = Field(None, max_length=120000)
    additional_urls: Optional[List[str]] = Field(
        default=None,
        max_length=6,
        description="Extra public URLs to scrape (pricing, LinkedIn, blog, etc.)",
    )


class AnalyzeCompanyResponse(BaseModel):
    industry: str
    company_description: str
    icp_description: str
    prospect_roles: List[str]
    prospect_company_size_range: str
    sales_methodology: str
    common_objections: List[str]
    core_value_proposition: str
    website_scraped: bool
    sources_used: List[str]
    # Analyst-style narrative blocks (grounded in provided context; may infer cautiously).
    analyst_snapshot: str = ""
    competitive_context: str = ""
    market_signals: str = ""
    org_culture_ethics: str = ""
    gaps_and_risks: str = ""
    scraped_url_excerpts: List[Dict[str, Any]] = Field(default_factory=list)


class ExtractDocumentResponse(BaseModel):
    text: str
    char_count: int
    source_type: str  # "pdf" or "text"


# --- Company Information ---


class CompanyDnaCreate(BaseModel):
    company_name: str = Field(..., min_length=1, max_length=255)
    industry: Optional[str] = None
    company_size: Optional[str] = None
    company_one_pager: Optional[str] = None
    company_description: Optional[str] = None
    company_website: Optional[str] = None
    prospect_roles: Optional[List[str]] = None
    icp_description: Optional[str] = None
    prospect_company_size_range: Optional[str] = None
    sales_methodology: Optional[str] = None


class CompanyDnaResponse(BaseModel):
    id: UUID
    organization_id: UUID
    company_name: str
    industry: Optional[str] = None
    company_size: Optional[str] = None
    company_one_pager: Optional[str] = None
    company_description: Optional[str] = None
    company_website: Optional[str] = None
    prospect_roles: Optional[List[str]] = None
    icp_description: Optional[str] = None
    prospect_company_size_range: Optional[str] = None
    sales_methodology: Optional[str] = None
    ai_generated_objections: Optional[List[dict]] = None
    ai_insights: Optional[dict] = None
    created_at: datetime
    updated_at: datetime
    is_prefilled: bool = False

    class Config:
        from_attributes = True


class GenerateInsightsResponse(BaseModel):
    ai_generated_objections: List[dict]
    ai_insights: dict


class UploadDocumentResponse(BaseModel):
    extracted_text: str


# --- Hatch Config ---

VALID_TRAINING_DURATIONS = ["fast_track", "standard", "deep_ramp"]


class HatchConfigUpdate(BaseModel):
    """Partial update for hatch config. All fields optional so admins can save
    one section at a time (product context, training structure,
    completion rules)."""

    # Product & Messaging Context
    product_description: Optional[str] = None
    core_value_proposition: Optional[str] = None
    common_objections: Optional[List[str]] = None
    common_buying_scenarios: Optional[List[str]] = None

    # Training Structure
    training_duration: Optional[Literal["fast_track", "standard", "deep_ramp"]] = None
    training_mix: Optional[Dict[str, Any]] = None

    # Completion Rules
    must_complete_all_modules: Optional[bool] = None
    can_skip_optional: Optional[bool] = None
    can_retry_failed: Optional[bool] = None


class HatchConfigResponse(BaseModel):
    id: UUID
    organization_id: UUID
    product_description: Optional[str] = None
    core_value_proposition: Optional[str] = None
    common_objections: Optional[List[str]] = None
    common_buying_scenarios: Optional[List[str]] = None
    training_duration: Optional[str] = None
    training_mix: Optional[Dict[str, Any]] = None
    min_ai_calls: Optional[int] = None
    min_passing_score: Optional[int] = None
    must_complete_all_modules: Optional[bool] = None
    can_skip_optional: Optional[bool] = None
    can_retry_failed: Optional[bool] = None
    curriculum_generated: bool = False
    setup_completed: bool = False
    setup_checklist_progress: dict
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- DNA deep enrichment (post-onboarding) ---


class DnaEnrichmentStatusResponse(BaseModel):
    organization_id: UUID
    status: str = Field(
        description="not_started, pending, complete, or failed",
    )
    updated_at: Optional[str] = None
    error: Optional[str] = None


# --- CRM deal enrichment (admin) ---

VALID_CRM_ENRICHMENT_DAYS = (30, 60, 90, 180)


class CrmEnrichmentStartRequest(BaseModel):
    """Timeline window for HubSpot / Salesforce deal pull."""

    timeline_days: int = Field(
        ...,
        description="Lookback window in days (30, 60, 90, or 180).",
    )

    @field_validator("timeline_days")
    @classmethod
    def check_timeline_days(cls, v: int) -> int:
        if v not in VALID_CRM_ENRICHMENT_DAYS:
            raise ValueError("timeline_days must be one of: 30, 60, 90, 180")
        return v


class CrmEnrichmentStartResponse(BaseModel):
    status: Literal["started"] = "started"
    timeline_days: int


class CrmEnrichmentStatusResponse(BaseModel):
    status: str = Field(
        description="not_started, pending, complete, or failed",
    )
    timeline_days: int = 0
    deals_analyzed: int = 0
    objections_found: int = 0
    win_rate: float = 0.0
    updated_at: str = ""
    error: Optional[str] = None


# --- Checklist ---


class ChecklistItemStatus(BaseModel):
    key: str
    label: str
    completed: bool
    order: int
    route: str


class ChecklistResponse(BaseModel):
    items: List[ChecklistItemStatus]
    completed_count: int
    total_count: int
    all_completed: bool


# --- Dashboard ---


class DashboardResponse(BaseModel):
    checklist: ChecklistResponse
    organization_name: str
    has_company_dna: bool
    has_hatch_config: bool
    invited_count: int
    setup_completed: bool


# --- Course Preview ---


class ContentBlockPreview(BaseModel):
    id: UUID
    block_type: str
    order_index: int
    title: Optional[str] = None
    content: Optional[dict] = None

    class Config:
        from_attributes = True


class ModulePreview(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    milestone_call_config: Optional[dict] = None
    assessment_quiz_config: Optional[dict] = None
    content_blocks: List[ContentBlockPreview] = []

    class Config:
        from_attributes = True


class CoursePreviewResponse(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    status: str
    version: str
    is_active: bool
    module_count: int
    modules: List[ModulePreview] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- Hatch course enrollment (admin) ---


class HatchCourseEnrollRequest(BaseModel):
    """Assign org members to a specific Hatch course (creates/updates hatch_enrollments rows)."""

    profile_ids: List[UUID] = Field(..., min_length=1, max_length=200)


class HatchCourseEnrollPersonResult(BaseModel):
    profile_id: str
    outcome: Literal[
        "enrolled", "reactivated", "already_active", "already_completed", "invalid_profile"
    ]
    enrollment_id: Optional[str] = None
    detail: Optional[str] = None


class HatchCourseEnrollResponse(BaseModel):
    course_id: str
    course_title: str
    results: List[HatchCourseEnrollPersonResult]


# --- Enhanced Dashboard ---


class TeamStats(BaseModel):
    total_enrolled: int = 0
    in_progress: int = 0
    completed: int = 0
    graduated: int = 0
    avg_progress_percent: float = 0.0


class CourseSummary(BaseModel):
    id: Optional[UUID] = None
    title: Optional[str] = None
    status: Optional[str] = None
    module_count: int = 0
    has_content: bool = False


class EnhancedDashboardResponse(BaseModel):
    checklist: ChecklistResponse
    organization_name: str
    has_company_dna: bool
    has_hatch_config: bool
    invited_count: int
    setup_completed: bool
    team_stats: TeamStats
    course_summary: CourseSummary
    dna_overall_pct: int = 0
    dna_industry: Optional[str] = None
    new_hire_module_target: int = 13
    new_hire_course_title: Optional[str] = None


class DnaModuleGenerationJobStatusResponse(BaseModel):
    """Poll this after POST /course/generate-modules returns 202."""

    job_id: str
    status: str  # queued | processing | succeeded | failed
    course_id: Optional[str] = None
    modules_count: Optional[int] = None
    error: Optional[str] = None
