"""
Shared payload builders and chunked LLM helpers for new-hire module bundles.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from app.ai_orchestrator.hatch.company_dna.context_chunks import build_chunked_prompt
from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json


def company_name(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def guided_practice(simulates: List[str], practices: List[str]) -> Dict[str, Any]:
    return {
        "title": "Guided Practice",
        "learningContentHeading": "The AI simulates:" if simulates else "Learning Content",
        "learningContentItems": simulates,
        "sections": (
            [{"heading": "The rep practices:", "items": practices, "body": ""}] if practices else []
        ),
        "body": "Coaching enabled.",
    }


def sections_lesson(
    title: str,
    lesson_label: str,
    sections: List[Dict[str, Any]],
    *,
    admin: bool = True,
) -> Dict[str, Any]:
    return {
        "title": title,
        "lessonLabel": lesson_label,
        "sections": sections,
        "adminCustomizationArea": admin,
    }


def examples_lesson(
    lesson_label: str,
    cards: List[Dict[str, Any]],
) -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": lesson_label,
        "cards": cards,
        "adminCustomizationArea": True,
    }


def standard_quiz(question: str, options: List[str], correct: int = 0) -> Dict[str, Any]:
    return {
        "question": question,
        "options": options,
        "correctIndex": correct,
        "feedbackRight": "Right — clear, customer-focused, and conversational.",
        "feedbackWrong": "Review the lesson and try again with a simpler, buyer-centered approach.",
    }


def standard_assessment(
    module_title: str,
    scenario_brief: str,
    objectives: List[str],
    questions: List[str],
    evaluates: Optional[List[str]] = None,
) -> Dict[str, Any]:
    return {
        "moduleTitle": module_title,
        "scenarioTitle": f"{module_title} — live voice certification",
        "prospectName": "Taylor",
        "prospectRole": "Buyer",
        "scenarioBrief": scenario_brief,
        "objectives": objectives,
        "certificationQuestions": questions,
        "mustExplain": objectives[:3],
        "aiEvaluates": evaluates
        or [
            "clarity",
            "confidence",
            "professionalism",
            "customer focus",
            "conversational flow",
        ],
        "passingScore": 65,
        "durationSeconds": 300,
        "botBehaviors": [
            "ask_follow_up_questions",
            "challenge_vague_answers",
            "coach_professional_language",
        ],
    }


async def llm_json_for_module(
    organization_id,
    *,
    module_name: str,
    focus: str,
    user_schema: str,
    system_extra: str = "",
    temperature: float = 0.28,
    timeout: float = 120.0,
) -> Optional[dict]:
    ctx = build_full_generation_context(organization_id)
    chunk = build_chunked_prompt(ctx, focus=focus)
    from app.features.hatch_courses.generation_prompts import build_senior_rep_persona

    persona = build_senior_rep_persona(organization_id)
    system = (
        f"You are a sales enablement writer for Module: {module_name}. "
        "Return ONLY valid JSON. Use Company DNA — no generic methodology. "
        "Tone: clear, simple, conversational, customer-focused. "
        f"{persona}\n{system_extra}"
    )
    user = f"COMPANY DNA (chunked):\n{chunk}\n\n{user_schema}"
    try:
        parsed = await openai_chat_json(system, user, temperature=temperature, timeout=timeout)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None
