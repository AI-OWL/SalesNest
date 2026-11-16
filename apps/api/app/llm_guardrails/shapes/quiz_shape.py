"""What a quiz JSON blob must look like before we even run Python checks."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class QuizQuestionShape(BaseModel):
    """One multiple-choice item."""

    model_config = ConfigDict(extra="forbid")

    question: str = Field(description="Scenario-based question the rep answers.")
    options: list[str] = Field(description="Answer choices. Must be exactly four strings.")
    correct_answer: int = Field(
        description="0-based index of the single correct option (0, 1, 2, or 3)."
    )
    explanation: str = Field(
        description="Why the correct option is right on a real call (1-2 sentences)."
    )


class ModuleQuizShape(BaseModel):
    """In-module quiz: exactly 5 questions before voice certification."""

    model_config = ConfigDict(extra="forbid")

    questions: list[QuizQuestionShape] = Field(
        description="Five MCQs that test judgment, not trivia."
    )


class AssessmentQuizShape(BaseModel):
    """End-of-module assessment quiz."""

    model_config = ConfigDict(extra="forbid")

    questions: list[QuizQuestionShape] = Field(
        description="Four to eight MCQs covering the module."
    )
    pass_threshold: float = Field(description="Pass bar from 0.8 to 1.0. Never below 0.8.")
    max_attempts: int = Field(description="How many times the rep may retry.")
