"""
Hatch Admin Schemas - Request/response models for Hatch admin configuration
"""

from datetime import datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# --- Company DNA ---


# --- AI Company Analyzer ---


class AnalyzeCompanyRequest(BaseModel):
    company_name: str = Field(..., min_length=1, max_length=255)
    website_url: Optional[str] = Field(None, max_length=512)
    product_description: Optional[str] = Field(None, max_length=5000)
    value_proposition: Optional[str] = Field(None, max_length=2000)
    document_text: Optional[str] = Field(None, max_length=30000)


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


class ExtractDocumentResponse(BaseModel):
    text: str
    char_count: int
    source_type: str  # "pdf" or "text"


# --- Company DNA ---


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

    class Config:
        from_attributes = True


class GenerateInsightsResponse(BaseModel):
    ai_generated_objections: List[dict]
    ai_insights: dict


# --- Hatch Config ---

VALID_SALES_OUTCOMES = [
    "clear_problem_articulation",
    "strong_discovery",
    "objections_handled",
    "buyer_engagement",
    "controlled_conversation_flow",
]

VALID_TRAINING_DURATIONS = ["fast_track", "standard", "deep_ramp"]


class HatchConfigUpdate(BaseModel):
    """Partial update for hatch config. All fields optional so admins can save
    one section at a time (sales outcomes, product context, training structure,
    completion rules)."""

    # Sales Outcomes (Item 2)
    sales_outcomes: Optional[List[str]] = None

    # Product & Messaging Context (Item 3)
    product_description: Optional[str] = None
    core_value_proposition: Optional[str] = None
    common_objections: Optional[List[str]] = None
    common_buying_scenarios: Optional[List[str]] = None

    # Training Structure (Item 6)
    training_duration: Optional[Literal["fast_track", "standard", "deep_ramp"]] = None
    training_mix: Optional[Dict[str, int]] = None
    min_ai_calls: Optional[int] = Field(None, ge=1, le=50)
    min_passing_score: Optional[int] = Field(None, ge=0, le=100)

    # Completion Rules (Item 5)
    must_complete_all_modules: Optional[bool] = None
    can_skip_optional: Optional[bool] = None
    can_retry_failed: Optional[bool] = None

    @field_validator("sales_outcomes")
    @classmethod
    def validate_sales_outcomes(cls, v):
        if v is not None:
            if len(v) < 2 or len(v) > 3:
                raise ValueError("Must select 2-3 sales outcomes")
            for outcome in v:
                if outcome not in VALID_SALES_OUTCOMES:
                    raise ValueError(f"Invalid sales outcome: {outcome}")
        return v

    @field_validator("training_mix")
    @classmethod
    def validate_training_mix(cls, v):
        if v is not None:
            required_keys = {"reading", "ai_calls", "quizzes"}
            if set(v.keys()) != required_keys:
                raise ValueError(f"training_mix must have keys: {required_keys}")
            total = sum(v.values())
            if total != 100:
                raise ValueError(f"training_mix must total 100, got {total}")
            if v.get("ai_calls", 0) < 30:
                raise ValueError("AI calls must be at least 30%")
            for key, val in v.items():
                if val < 0:
                    raise ValueError(f"{key} cannot be negative")
        return v


class HatchConfigResponse(BaseModel):
    id: UUID
    organization_id: UUID
    sales_outcomes: Optional[List[str]] = None
    product_description: Optional[str] = None
    core_value_proposition: Optional[str] = None
    common_objections: Optional[List[str]] = None
    common_buying_scenarios: Optional[List[str]] = None
    training_duration: Optional[str] = None
    training_mix: Optional[Dict[str, int]] = None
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
