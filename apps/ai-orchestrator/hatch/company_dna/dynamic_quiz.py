"""
Per-learner dynamic quizzes for Company Information (new question set when DNA changes).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json

from ..coach_voice import COACH_FULL_CONTRACT, COACH_QUIZ_FEEDBACK
from ..new_hire_program.service import dna_content_fingerprint
from .context_chunks import build_chunked_prompt

logger = logging.getLogger(__name__)


async def generate_personalized_quiz(
    organization_id: UUID,
    user_id: str,
    *,
    lesson_context: str = "",
) -> Dict[str, Any]:
    """LLM-generated MCQ — unique per user_id + DNA fingerprint."""
    full_ctx = build_full_generation_context(organization_id)
    ctx = build_chunked_prompt(full_ctx, focus="quiz")
    fp = dna_content_fingerprint(organization_id)

    from app.prompts.hatch.lessons.render import lesson_writer_system

    system = lesson_writer_system("dynamic_quiz")

    user = f"""COMPANY CONTEXT:
{ctx[:8000]}

Learner id (vary phrasing, not facts): {user_id[:8]}
DNA version: {fp}
Prior lesson summary:
{lesson_context[:2000]}

Return JSON:
{{
  "questions": [
    {{
      "question": "realistic scenario question",
      "options": ["four options", "one clearly best", "plausible miss", "clear miss"],
      "correct_answer": 0,
      "explanation": "1-2 sentences: why the correct option is right here"
    }}
  ]
}}

Write 4 or 5 questions. Each must have exactly 4 options.

{COACH_FULL_CONTRACT}

{COACH_QUIZ_FEEDBACK}
"""

    try:
        from app.llm_guardrails import deliver_module_quiz
        from app.llm_guardrails.shapes import ModuleQuizShape

        parsed = await openai_chat_json(
            system,
            user,
            temperature=0.55,
            timeout=45.0,
            schema_model=ModuleQuizShape,
            schema_name="module_quiz",
        )
        payload = deliver_module_quiz(parsed, topic="Company Information")
        payload["dynamic"] = True
        payload["dynamicPerLearner"] = True
        payload["dna_fingerprint"] = fp
        return payload
    except Exception as e:
        logger.warning("dynamic quiz LLM failed: %s", e)

    name = "your company"
    for line in full_ctx.splitlines():
        if line.startswith("COMPANY:"):
            name = line.replace("COMPANY:", "").strip() or name
            break

    from app.llm_guardrails import deliver_module_quiz

    fallback = deliver_module_quiz({}, topic=name)
    fallback["dynamic"] = True
    fallback["dynamicPerLearner"] = True
    fallback["dna_fingerprint"] = fp
    return fallback


def _quiz_cache_from_progress(progress: Any) -> Dict[str, Any]:
    if not progress:
        return {}
    mp = getattr(progress, "module_practice", None) or {}
    if not isinstance(mp, dict):
        return {}
    dq = mp.get("dynamic_quizzes")
    return dq if isinstance(dq, dict) else {}


async def resolve_quiz_payload_for_learner(
    organization_id: UUID,
    user_id: str,
    block_id: UUID,
    static_content: Optional[Dict[str, Any]],
    progress: Any,
    *,
    lesson_digest: str = "",
) -> Dict[str, Any]:
    """
    Return cached per-user quiz or generate a new one when DNA fingerprint changes.
    """
    fp = dna_content_fingerprint(organization_id)
    cache = _quiz_cache_from_progress(progress)
    key = str(block_id)
    entry = cache.get(key) if isinstance(cache.get(key), dict) else None

    if entry and entry.get("dna_fingerprint") == fp and (
        entry.get("question") or entry.get("questions")
    ):
        from app.llm_guardrails import deliver_module_quiz

        try:
            return deliver_module_quiz(entry, topic="Company Information")
        except Exception:
            pass

    quiz = await generate_personalized_quiz(
        organization_id,
        user_id,
        lesson_context=lesson_digest,
    )
    return quiz
