"""Pydantic schemas for Adaptive Review / Practice API."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

SessionKind = Literal[
    "warmup",
    "due_review",
    "mistakes",
    "course_checkin",
    "mastery_test",
    "cross_course",
    "interleaved",
]


class PracticeHubOut(BaseModel):
    due: int
    weak: int
    mistakes: int
    predicted_forgetting: int
    mastery_tests_available: int
    backlog_estimate_days: int
    backlog_items: int
    enabled: bool = True


class SessionCreate(BaseModel):
    kind: SessionKind = "due_review"
    course_id: Optional[UUID] = None
    lesson_id: Optional[UUID] = None


class QuestionOut(BaseModel):
    id: UUID
    item_id: UUID
    format: str
    prompt: str
    payload: dict[str, Any]
    hints_available: bool = False
    difficulty: int = 3
    item_title: Optional[str] = None


class SessionOut(BaseModel):
    id: UUID
    kind: SessionKind
    course_id: Optional[UUID] = None
    lesson_id: Optional[UUID] = None
    started_at: datetime
    questions: list[QuestionOut]
    backlog_estimate_days: int = 0
    total: int = 0


class AnswerIn(BaseModel):
    question_id: UUID
    answer: Any
    response_ms: int = Field(ge=0, default=0)
    hint_used: bool = False
    confidence: Optional[int] = Field(default=None, ge=1, le=3)
    idempotency_key: Optional[str] = Field(default=None, max_length=128)


class AnswerOut(BaseModel):
    correct: bool
    score: float
    explanation: Optional[str] = None
    feedback: Optional[str] = None
    requeue: bool = False
    next_question: Optional[QuestionOut] = None
    lesson_deep_link: Optional[str] = None
    attempt_id: UUID


class SessionCompleteOut(BaseModel):
    session_id: UUID
    accuracy: float
    items_strengthened: int
    items_to_revisit: list[dict[str, Any]]
    next_review_at: Optional[datetime] = None
    xp: int = 0
    summary: dict[str, Any] = Field(default_factory=dict)


class LoginEventOut(BaseModel):
    days_inactive: int
    suggested_session_kind: Optional[SessionKind] = None
    message: Optional[str] = None


class ConceptMasteryOut(BaseModel):
    concept_id: UUID
    name: str
    mastery: float
    course_id: Optional[UUID] = None


class ConceptProgressOut(BaseModel):
    concepts: list[ConceptMasteryOut]
    weak: list[ConceptMasteryOut]
    strong: list[ConceptMasteryOut]


class RetentionPoint(BaseModel):
    day: int
    mean_p_recall: float


class CourseRetentionOut(BaseModel):
    course_id: UUID
    points: list[RetentionPoint]
    predicted_forgetting_dates: list[datetime]


class PrerequisiteGapOut(BaseModel):
    has_gaps: bool
    gaps: list[ConceptMasteryOut]
    suggested_kind: SessionKind = "due_review"
    estimated_minutes: int = 3


class MistakeItemOut(BaseModel):
    item_id: UUID
    title: str
    wrong_count: int
    lapses: int
    last_format: Optional[str] = None


class ExplainOut(BaseModel):
    explanation: str
    example: Optional[str] = None
    cached: bool = False
