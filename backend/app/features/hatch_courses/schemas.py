"""
Hatch Courses Schemas - Request/response models for course and module CRUD,
AI wizard, content generation, and editing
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
    pass_threshold: float = Field(0.8, ge=0.0, le=1.0)
    max_attempts: int = Field(3, ge=1, le=10)


# ============================================================
# Content Block CRUD
# ============================================================


class ContentBlockCreate(BaseModel):
    block_type: Literal["reading", "inline_quiz", "inline_call"]
    order_index: Optional[int] = None
    content: Dict[str, Any] = Field(...)

    @field_validator("content")
    @classmethod
    def validate_content_matches_type(cls, v, info):
        block_type = info.data.get("block_type")
        if block_type == "reading":
            if "markdown" not in v:
                raise ValueError("reading block must have 'markdown' key")
        elif block_type == "inline_quiz":
            for key in ("question", "options", "correct_index", "explanation"):
                if key not in v:
                    raise ValueError(f"inline_quiz block must have '{key}' key")
        elif block_type == "inline_call":
            for key in ("scenario", "persona_config", "objectives"):
                if key not in v:
                    raise ValueError(f"inline_call block must have '{key}' key")
        return v


class ContentBlockUpdate(BaseModel):
    block_type: Optional[Literal["reading", "inline_quiz", "inline_call"]] = None
    order_index: Optional[int] = None
    content: Optional[Dict[str, Any]] = None


class ContentBlockResponse(BaseModel):
    id: str
    module_id: str
    block_type: str
    order_index: int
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


class ModuleUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None
    is_required: Optional[bool] = None
    has_milestone_call: Optional[bool] = None
    has_assessment_quiz: Optional[bool] = None
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None
    status: Optional[Literal["draft", "ready", "published"]] = None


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
    status: str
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


class CourseUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None


class CourseResponse(BaseModel):
    id: str
    organization_id: str
    title: str
    description: Optional[str] = None
    status: str
    version: int
    created_by: str
    published_at: Optional[str] = None
    modules: List[ModuleResponse] = []
    created_at: str
    updated_at: str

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


# ============================================================
# Content Generation
# ============================================================


class GenerateContentRequest(BaseModel):
    module_id: Optional[str] = None


class GenerateContentResponse(BaseModel):
    modules_generated: int
    modules: List[ModuleResponse]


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


# ============================================================
# Publish
# ============================================================


class PublishResponse(BaseModel):
    course_id: str
    version: int
    published_at: str
    curriculum_generated: bool
    message: str
