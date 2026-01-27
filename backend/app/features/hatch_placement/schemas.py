"""
Hatch Placement Schemas - Request/response models for placement assessment
"""

from datetime import datetime
from typing import Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# --- Nested Schemas ---


class CallScenarioPersonaConfig(BaseModel):
    name: str
    role: Optional[str] = None
    company: Optional[str] = None
    personality: Optional[str] = None
    system_prompt: Optional[str] = None
    disc_type: Optional[str] = None
    industry: Optional[str] = None
    company_type: Optional[str] = None
    background: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: Optional[List[str]] = None


class CallScenarioSchema(BaseModel):
    title: str
    description: str
    persona_config: CallScenarioPersonaConfig
    objectives: List[str]
    module_ids: List[str]
    competency: str
    duration_seconds: int = Field(default=300, ge=60, le=900)


class QuizQuestionSchema(BaseModel):
    question: str
    options: List[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0)
    module_ids: List[str]
    competency: str


# --- Placement Config ---


class PlacementConfigUpdateRequest(BaseModel):
    enabled: Optional[bool] = None
    placement_threshold: Optional[float] = Field(None, ge=0.0, le=1.0)


class NeverSkipModulesRequest(BaseModel):
    module_ids: List[str]


class PlacementConfigResponse(BaseModel):
    id: UUID
    course_id: UUID
    organization_id: UUID
    enabled: bool
    placement_threshold: float
    quiz_questions: Optional[List[dict]] = None
    call_scenarios: Optional[List[dict]] = None
    never_skip_module_ids: List[str] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- Placement Attempt ---


class StartPlacementRequest(BaseModel):
    enrollment_id: str


class QuizSubmitRequest(BaseModel):
    answers: List[Dict]
    # Each dict: { "question_index": int, "selected": int }


class QuizSubmitResponse(BaseModel):
    quiz_score: float
    quiz_module_scores: Dict[str, float]
    total_correct: int
    total_questions: int


class CallStartResponse(BaseModel):
    training_session_id: str
    scenario: CallScenarioSchema
    websocket_url: str


class CallCompleteRequest(BaseModel):
    training_session_id: str


class CallCompleteResponse(BaseModel):
    scenario_index: int
    score: float
    objectives_met: Dict[str, bool]
    module_scores: Dict[str, float]
    calls_completed: int
    total_calls: int


class PlacementCompleteResponse(BaseModel):
    overall_module_scores: Dict[str, float]
    skipped_module_ids: List[str]
    skipped_module_count: int
    total_modules: int
    placement_threshold: float


class PlacementAttemptResponse(BaseModel):
    id: UUID
    enrollment_id: UUID
    user_id: UUID
    status: str
    quiz_submitted: bool
    quiz_score: Optional[float] = None
    quiz_module_scores: Optional[Dict[str, float]] = None
    calls_completed: int
    call_results: Optional[List[Dict]] = None
    overall_module_scores: Optional[Dict[str, float]] = None
    skipped_module_ids: List[str] = []
    started_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PlacementResultsModuleEntry(BaseModel):
    module_id: str
    title: str
    score: Optional[float] = None
    threshold: float
    skipped: bool
    never_skippable: bool


class PlacementResultsResponse(BaseModel):
    attempt: PlacementAttemptResponse
    modules: List[PlacementResultsModuleEntry]


# --- Admin Results ---


class AdminPlacementResultRow(BaseModel):
    user_id: str
    user_name: str
    user_email: str
    attempt_id: str
    status: str
    quiz_score: Optional[float] = None
    calls_completed: int
    skipped_count: int
    total_modules: int
    completed_at: Optional[datetime] = None


class AdminPlacementResultsResponse(BaseModel):
    results: List[AdminPlacementResultRow]
    total_count: int
