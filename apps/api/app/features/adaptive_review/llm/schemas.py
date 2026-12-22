"""Structured-output schemas for adaptive-review LLM jobs."""

from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field


class FreeTextGradeOut(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    is_correct: bool
    missing_points: List[str] = Field(default_factory=list)
    feedback: str = Field(max_length=400)
    misconception_tag: Optional[str] = None


class RemediationOut(BaseModel):
    explanation: str = Field(max_length=600)
    example: str = Field(max_length=400)
    insufficient_context: bool = False


class ExtractedItem(BaseModel):
    title: str
    source_text: str
    difficulty: int = Field(ge=1, le=5, default=3)
    concept_names: List[str] = Field(default_factory=list)


class ExtractionOut(BaseModel):
    items: List[ExtractedItem] = Field(default_factory=list)
    concepts: List[str] = Field(default_factory=list)
    insufficient_context: bool = False


class GeneratedQuestion(BaseModel):
    format: str
    prompt: str
    payload: dict
    explanation: str
    difficulty: int = Field(ge=1, le=5, default=3)


class QuestionGenOut(BaseModel):
    questions: List[GeneratedQuestion] = Field(default_factory=list)
    insufficient_context: bool = False


class CriticOut(BaseModel):
    quality_score: float = Field(ge=0.0, le=1.0)
    reject: bool
    reason: str = ""
