"""Pre-delivery guardrails for LLM output.

Doors, in order:

1. Shape — OpenAI must return JSON that matches a Pydantic model
   (`response_format={"type": "json_schema", "strict": true}`).
2. Fast checks — deterministic Python (word counts, 4 options, 5 quiz questions,
   voice prompt must include objection triggers + scenario goals).
3. Fact judge — gpt-4o scores gpt-4o-mini drafts on grounding, relevance, and
   safety/policy vs retrieved Company Information. Below 0.95 → one constrained retry
   (tighter DNA, temperature 0), then a graceful fallback.

If a door fails, the content does not reach a learner or the video renderer.

Product-level AI engineering (approval gates, tenancy, eval harness, confidence,
Agent Proposes / Human Disposes) lives in ``app.ai_harness`` — compose both layers.
"""

from app.llm_guardrails.fact_judge import FactCheckVerdict, score_claims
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
    ClaimCheck,
    FactJudgeScore,
    ModuleQuizShape,
    QuizQuestionShape,
)
from app.llm_guardrails.verify_facts import context_from_sources, verify_or_retry

__all__ = [
    "CheckFailure",
    "GuardrailFailure",
    "FactCheckVerdict",
    "ClaimCheck",
    "FactJudgeScore",
    "ModuleQuizShape",
    "AssessmentQuizShape",
    "QuizQuestionShape",
    "deliver_module_quiz",
    "deliver_assessment_quiz",
    "deliver_course_script",
    "ensure_voice_prompt",
    "voice_parts_from_metadata",
    "extract_questions",
    "to_block_payload",
    "openai_response_format",
    "to_openai_strict_schema",
    "score_claims",
    "verify_or_retry",
    "context_from_sources",
]
