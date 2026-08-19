"""Pre-delivery guardrails for LLM output.

Two doors, in order:

1. Shape — OpenAI must return JSON that matches a Pydantic model
   (`response_format={"type": "json_schema", "strict": true}`).
2. Fast checks — deterministic Python (word counts, 4 options, 4–5 quiz questions,
   voice prompt must include objection triggers + scenario goals).

If either door fails, the content does not reach a learner or the video renderer.
"""

from app.llm_guardrails.failures import CheckFailure, GuardrailFailure
from app.llm_guardrails.gate import (
    deliver_assessment_quiz,
    deliver_course_script,
    deliver_module_quiz,
    ensure_voice_prompt,
    voice_parts_from_metadata,
)
from app.llm_guardrails.openai_strict import openai_response_format, to_openai_strict_schema
from app.llm_guardrails.quiz_payload import extract_questions, to_block_payload
from app.llm_guardrails.shapes import (
    AssessmentQuizShape,
    LlmVideoScriptShape,
    ModuleQuizShape,
    QuizQuestionShape,
)

__all__ = [
    "CheckFailure",
    "GuardrailFailure",
    "ModuleQuizShape",
    "AssessmentQuizShape",
    "QuizQuestionShape",
    "LlmVideoScriptShape",
    "deliver_module_quiz",
    "deliver_assessment_quiz",
    "deliver_course_script",
    "ensure_voice_prompt",
    "voice_parts_from_metadata",
    "extract_questions",
    "to_block_payload",
    "openai_response_format",
    "to_openai_strict_schema",
]
