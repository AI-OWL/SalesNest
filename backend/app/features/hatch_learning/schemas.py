"""
Hatch Learning Schemas - Pydantic request/response DTOs
"""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


# --- Content Block Schemas ---


class ContentBlockResponse(BaseModel):
    id: UUID
    block_type: str
    order_index: int
    title: Optional[str] = None
    content: Optional[dict] = None
    is_completed: bool = False

    class Config:
        from_attributes = True


# --- Module Schemas ---


class ModuleSummary(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    status: str
    progress_status: str = "not_started"
    blocks_completed: int = 0
    blocks_total: int = 0

    class Config:
        from_attributes = True


class ModuleDetailResponse(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    milestone_call_config: Optional[dict] = None
    assessment_quiz_config: Optional[dict] = None
    content_blocks: list[ContentBlockResponse] = []
    progress_status: str = "not_started"
    blocks_completed: list[str] = []
    milestone_call_passed: Optional[bool] = None
    milestone_call_score: Optional[float] = None
    milestone_call_attempts: int = 0
    assessment_quiz_passed: Optional[bool] = None
    assessment_quiz_score: Optional[float] = None
    assessment_quiz_attempts: int = 0
    time_spent_seconds: int = 0

    class Config:
        from_attributes = True


# --- Enrollment Schemas ---


class EnrollmentResponse(BaseModel):
    id: UUID
    course_id: UUID
    course_title: str
    course_description: Optional[str] = None
    course_version: Optional[str] = None
    status: str
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    modules: list[ModuleSummary] = []
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0

    class Config:
        from_attributes = True


# --- Quiz Schemas ---


class QuizAnswer(BaseModel):
    question_id: str
    selected_answer: str


class InlineQuizSubmitRequest(BaseModel):
    answers: list[QuizAnswer]


class AssessmentQuizSubmitRequest(BaseModel):
    answers: list[QuizAnswer]


class QuizResultResponse(BaseModel):
    score: float
    passed: bool
    total_questions: int
    correct_answers: int
    feedback: Optional[dict] = None


# --- Call Schemas ---


class CallStartResponse(BaseModel):
    call_attempt_id: UUID
    training_session_id: Optional[UUID] = None
    ws_url: Optional[str] = None
    persona_name: Optional[str] = None
    objectives: list[str] = []


class CallCompleteRequest(BaseModel):
    score: Optional[float] = None
    objectives_met: Optional[dict] = None
    duration_seconds: Optional[int] = None


class CallCompleteResponse(BaseModel):
    passed: bool
    score: float
    objectives_met: Optional[dict] = None
    attempts: int


# --- Module Completion ---


class ModuleCompleteResponse(BaseModel):
    module_id: UUID
    module_title: str
    status: str
    next_module_id: Optional[UUID] = None
    is_last_module: bool = False
    course_completed: bool = False


# --- Progress Overview ---


class ProgressOverviewResponse(BaseModel):
    enrollment_id: UUID
    course_title: str
    status: str
    modules: list[ModuleSummary] = []
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0
    total_time_spent_seconds: int = 0


# --- Graduation ---


class GraduateResponse(BaseModel):
    success: bool
    message: str
    graduated_at: Optional[datetime] = None


# --- Block Completion ---


class BlockCompleteResponse(BaseModel):
    block_id: UUID
    is_completed: bool = True


# --- Dev Reset ---


class DevResetResponse(BaseModel):
    success: bool
    message: str
