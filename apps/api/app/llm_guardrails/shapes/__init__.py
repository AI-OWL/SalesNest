"""Pydantic shapes sent to OpenAI as strict JSON Schema.

These describe *structure* (fields + types). Word counts and "exactly 4 options"
live in fast_checks — that split is intentional.
"""

from app.llm_guardrails.shapes.quiz_shape import (
    AssessmentQuizShape,
    ModuleQuizShape,
    QuizQuestionShape,
)
from app.llm_guardrails.shapes.video_script_shape import LlmVideoScriptShape, LlmVideoSceneShape
from app.llm_guardrails.shapes.voice_prompt_shape import VoicePromptParts
from app.llm_guardrails.shapes.judge_shape import ClaimCheck, FactJudgeScore

__all__ = [
    "QuizQuestionShape",
    "ModuleQuizShape",
    "AssessmentQuizShape",
    "LlmVideoSceneShape",
    "LlmVideoScriptShape",
    "VoicePromptParts",
    "ClaimCheck",
    "FactJudgeScore",
]
