"""
Hatch Courses Schemas - Request/response models for course and module CRUD,
Hatch, content generation, and editing
"""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

# ============================================================
# Content Block Schemas
# ============================================================


class ReadingContent(BaseModel):
    markdown: str = Field(..., min_length=1)


class InlineQuizContent(BaseModel):
    question: str = Field(..., min_length=1)
    options: List[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0)
    explanation: str = Field(..., min_length=1)


class InlineCallContent(BaseModel):
    scenario: str = Field(..., min_length=1)
    persona_config: Dict[str, Any] = Field(...)
    duration_seconds: int = Field(120, ge=30, le=600)
    objectives: List[str] = Field(..., min_length=1)


class MilestoneCallConfig(BaseModel):
    scenario: str = Field(..., min_length=1)
    persona_config: Dict[str, Any] = Field(...)
    objectives: List[str] = Field(..., min_length=1)
    pass_criteria: str = Field(..., min_length=1)
    duration_seconds: int = Field(300, ge=60, le=1800)
    max_attempts: int = Field(3, ge=1, le=10)


class AssessmentQuizQuestion(BaseModel):
    question: str = Field(..., min_length=1)
    options: List[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0)
    explanation: str = Field(..., min_length=1)


class AssessmentQuizConfig(BaseModel):
    questions: List[AssessmentQuizQuestion] = Field(..., min_length=1)
    pass_threshold: float = Field(0.8, ge=0.8, le=1.0)
    max_attempts: int = Field(3, ge=1, le=10)


# ============================================================
# Content Block CRUD
# ============================================================


BLOCK_TYPE_LITERAL = Literal[
    # Screen types (from screenFlowTypes)
    "intro",
    "read",
    "quiz",
    "knowledge_check",
    "complete",
    "activity_so_what",
    "activity_pitch_judge",
    "activity_signal_decoder",
    "activity_call_kill",
    "activity_objection_autopsy",
    "activity_qualification_funnel",
    "activity_linkedin_autopsy",
    "activity_personality_jukebox",
    "activity_iceberg_dig",
    "activity_push_or_pause",
    "activity_wire_tap",
    "activity_conversation_mix",
    "checkpoint_fill_blank",
    "checkpoint_traffic_light",
    "checkpoint_predict_reveal",
    "checkpoint_tune_the_line",
    "checkpoint_build_response",
    "checkpoint_circle_category",
    "checkpoint_rank_priority",
    "checkpoint_mcq",
    "checkpoint_true_false",
    "checkpoint_type_answer",
    "read_personality_types",
    "note_icp_verify",
    "note_personality_adapt",
    "arena_intro",
    "situation_brief",
    "situation_brief_2",
    "arena_call",
    "arena_mentor",
]


class ContentBlockCreate(BaseModel):
    block_type: BLOCK_TYPE_LITERAL  # type: ignore[valid-type]
    order_index: Optional[int] = None
    content: Dict[str, Any] = Field(...)


class ContentBlockUpdate(BaseModel):
    block_type: Optional[BLOCK_TYPE_LITERAL] = None  # type: ignore[valid-type]
    order_index: Optional[int] = None
    content: Optional[Dict[str, Any]] = None


class LessonHatchAssistRequest(BaseModel):
    """Ask Hatch about a text selection or rewrite/insert copy in one lesson block."""

    mode: Literal["ask", "rewrite", "insert"] = "ask"
    selected_text: str = Field(..., min_length=2, max_length=8000)
    message: str = Field("", max_length=4000)
    save: bool = True


class LessonHatchAssistResponse(BaseModel):
    mode: str
    answer: Optional[str] = None
    content: Optional[Dict[str, Any]] = None
    summary: Optional[str] = None
    saved: bool = False


class ContentBlockResponse(BaseModel):
    id: str
    module_id: str
    block_type: str
    order_index: int
    title: Optional[str] = None
    content: Dict[str, Any]
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class BlockReorderItem(BaseModel):
    id: str
    order_index: int


class BlockReorderRequest(BaseModel):
    blocks: List[BlockReorderItem]


# ============================================================
# Module CRUD
# ============================================================


class ModuleCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    order_index: Optional[int] = None
    is_required: bool = True
    has_milestone_call: bool = False
    has_assessment_quiz: bool = False
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None
    module_metadata: Optional[Dict[str, Any]] = None
    block_flow: Optional[List[str]] = None
    archetype: Optional[str] = None
    status: Optional[Literal["draft", "ready"]] = None


class ModuleUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None
    is_required: Optional[bool] = None
    has_milestone_call: Optional[bool] = None
    has_assessment_quiz: Optional[bool] = None
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None
    status: Optional[Literal["draft", "ready"]] = None
    module_metadata: Optional[Dict[str, Any]] = None
    block_flow: Optional[List[str]] = None
    archetype: Optional[str] = None


class ModuleResponse(BaseModel):
    id: str
    course_id: str
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None
    module_metadata: Optional[Dict[str, Any]] = None
    status: Literal["draft", "ready"]
    content_blocks: List[ContentBlockResponse] = []
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class ModuleReorderItem(BaseModel):
    id: str
    order_index: int


class ModuleReorderRequest(BaseModel):
    modules: List[ModuleReorderItem]


# ============================================================
# Course CRUD
# ============================================================


class CourseCreate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    library_audience: Optional[str] = Field(None, max_length=32)


class CourseUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None
    library_audience: Optional[str] = Field(None, max_length=32)


class CourseResponse(BaseModel):
    id: str
    organization_id: str
    title: str
    description: Optional[str] = None
    library_audience: Optional[str] = None
    status: str
    version: int
    created_by: str
    published_at: Optional[str] = None
    modules: List[ModuleResponse] = []
    created_at: str
    updated_at: str
    reused_draft: bool = False
    blueprint: Optional[Dict[str, Any]] = None
    blueprint_status: Optional[str] = None
    incomplete_module_count: Optional[int] = None

    class Config:
        from_attributes = True


class CourseSummaryResponse(BaseModel):
    """Lightweight course response without nested module content blocks."""

    id: str
    organization_id: str
    title: str
    description: Optional[str] = None
    status: str
    version: int
    module_count: int
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


# ============================================================
# Wizard (Guided Scaffolding)
# ============================================================


class WizardAnswerRequest(BaseModel):
    answer: str = Field(..., min_length=0)


class WizardQuestionResponse(BaseModel):
    question: str
    input_type: Literal["text", "select", "multiselect"]
    options: Optional[List[str]] = None
    is_final: bool = False
    question_number: int
    total_expected: int


class ScaffoldingModule(BaseModel):
    title: str
    description: str
    content_types: List[str]
    has_milestone_call: bool = False
    has_assessment_quiz: bool = False
    archetype: Optional[str] = None


class CourseScaffolding(BaseModel):
    title: str
    description: str
    modules: List[ScaffoldingModule]


class ScaffoldingResponse(BaseModel):
    scaffolding: CourseScaffolding
    message: str


class ApproveScaffoldingRequest(BaseModel):
    """Optional overrides when approving scaffolding."""

    title: Optional[str] = None
    description: Optional[str] = None
    use_static_template: Optional[bool] = (
        True  # Default: use static template from course_template.py
    )


# ============================================================
# Content Generation
# ============================================================


class PlanCustomModuleRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: str = Field(..., min_length=1, max_length=12000)
    exclude_module_id: Optional[str] = None


class PlanCustomModuleResponse(BaseModel):
    block_flow: List[str]
    preview_lines: List[str]
    rationale: str
    used_fallback: bool
    sibling_count: int
    course_context_chars: int
    quiz_topics: List[str] = Field(default_factory=list)


class GenerateContentRequest(BaseModel):
    module_id: Optional[str] = None
    block_id: Optional[str] = Field(
        default=None,
        description="With module_id, regenerate only this block; omit for full module/course regen.",
    )
    include_videos: bool = Field(
        default=True,
        description="Deprecated — no longer enqueues course videos. Kept for API compatibility.",
    )


class GenerateContentResponse(BaseModel):
    modules_generated: int
    modules: List[ModuleResponse]
    status: str = "complete"
    message: str = ""


# ============================================================
# Quick module from document
# ============================================================


class CreateModuleFromDocumentRequest(BaseModel):
    document_text: str = Field(..., min_length=50, max_length=200_000)
    title_hint: Optional[str] = Field(None, max_length=500)
    block_count: Optional[int] = Field(
        default=8,
        ge=5,
        le=20,
        description="Number of screens in the module (intro through complete).",
    )


# ============================================================
# AI-Assisted Editing
# ============================================================


class AiEditRequest(BaseModel):
    instruction: str = Field(
        ...,
        min_length=1,
        max_length=2000,
    )


class AiEditChange(BaseModel):
    action: str
    target: str
    details: str


class AiEditResponse(BaseModel):
    changes: List[AiEditChange]
    updated_course: CourseResponse
    message: str
    response_type: str = "changes"  # "changes" | "clarification"
    options: Optional[List[str]] = None
    allow_multiple: bool = False


class AiEditStreamEvent(BaseModel):
    event_type: str
    message: Optional[str] = None
    tool_name: Optional[str] = None
    tool_index: Optional[int] = None
    total_tools: Optional[int] = None
    change: Optional[AiEditChange] = None
    changes: Optional[List[AiEditChange]] = None
    updated_module: Optional[ModuleResponse] = None
    updated_course: Optional[CourseResponse] = None
    options: Optional[List[str]] = None
    allow_multiple: bool = False


# ============================================================
# Publish
# ============================================================


class PublishResponse(BaseModel):
    course_id: str
    version: int
    published_at: str
    curriculum_generated: bool
    message: str


# ============================================================
# Module Snapshots (Version History)
# ============================================================


class CreateSnapshotRequest(BaseModel):
    label: Optional[str] = Field(None, max_length=255)


class SnapshotResponse(BaseModel):
    id: str
    module_id: str
    version_number: int
    trigger: str
    label: Optional[str] = None
    module_data: Dict[str, Any]
    content_blocks_data: List[Dict[str, Any]]
    created_at: str

    class Config:
        from_attributes = True
