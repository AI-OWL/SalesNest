"""
Shared payload builders and chunked LLM helpers for new-hire module bundles.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from hatch.company_dna.context_chunks import build_chunked_prompt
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
    correct_text = ""
    if isinstance(options, list) and 0 <= correct < len(options):
        correct_text = str(options[correct] or "").strip().rstrip(".")
    why_right = (
        f"Why this is correct: {correct_text}. That move keeps the buyer in the center "
        "and invites a real conversation instead of a pitch."
        if correct_text
        else (
            "Why this is correct: it keeps the buyer in the center and invites a real "
            "conversation instead of pitching at them."
        )
    )
    why_wrong = (
        f"Why that is wrong: that choice pulls attention off the buyer. "
        f"Stronger move: {correct_text}."
        if correct_text
        else (
            "Why that is wrong: that choice pulls attention off the buyer. "
            "Prefer a clearer conversational move that invites dialogue."
        )
    )
    return {
        "question": question,
        "options": options,
        "correctIndex": correct,
        "feedbackRight": why_right,
        "feedbackWrong": why_wrong,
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
            "suggest_simplification",
            "redirect_unclear_explanations",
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
    from hatch.coach_voice import (
        COACH_EXAMPLE_WHY,
        COACH_FULL_CONTRACT,
        COACH_QUIZ_FEEDBACK,
    )

    system = (
        f"You are Hatch Coach writing Module: {module_name}. "
        "Return ONLY valid JSON. Use Company DNA — no generic methodology. "
        "Teach for every screen: explain the why, guide when wrong, appreciate when correct. "
        f"{COACH_FULL_CONTRACT}\n{persona}\n{COACH_QUIZ_FEEDBACK}\n"
        f"{COACH_EXAMPLE_WHY}\n{system_extra}"
    )
    user = f"COMPANY DNA (chunked):\n{chunk}\n\n{user_schema}"
    try:
        parsed = await openai_chat_json(system, user, temperature=temperature, timeout=timeout)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None
