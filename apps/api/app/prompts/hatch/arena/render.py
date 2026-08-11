"""Arena practice call prompts."""

from __future__ import annotations

from app.prompts.coach.coach_voice import (
    COACH_FULL_CONTRACT,
    COACH_VOICE_RULES,
)
from app.prompts.loader import render_prompt


def render_generate_prospect_prompt(*, company_context: str) -> str:
    return render_prompt(
        "hatch/arena/generate_prospect.j2",
        {"company_context": company_context},
    )


def render_generate_session_prompt(
    *,
    company_context: str,
    prospect_name: str,
    prospect_role: str,
    prospect_company: str,
    prospect_background: str,
    prospect_pain_points: str,
    prospect_objections: str,
    prospect_personality: str,
    retry_instruction: str,
    stage_title: str,
    stage_description: str,
    prospect_behavior: str,
    duration_seconds: int,
) -> str:
    return render_prompt(
        "hatch/arena/generate_session.j2",
        {
            "company_context": company_context,
            "prospect_name": prospect_name,
            "prospect_role": prospect_role,
            "prospect_company": prospect_company,
            "prospect_background": prospect_background,
            "prospect_pain_points": prospect_pain_points,
            "prospect_objections": prospect_objections,
            "prospect_personality": prospect_personality,
            "retry_instruction": retry_instruction,
            "stage_title": stage_title,
            "stage_description": stage_description,
            "prospect_behavior": prospect_behavior,
            "duration_seconds": duration_seconds,
        },
    )


def render_grade_call_prompt(
    *,
    stage_title: str,
    prospect_name: str,
    prospect_role: str,
    prospect_company: str,
    success_criteria: str,
    common_mistakes: str,
    transcript_text: str,
    duration_seconds: int,
    pass_threshold: int,
) -> str:
    return render_prompt(
        "hatch/arena/grade_call.j2",
        {
            "stage_title": stage_title,
            "prospect_name": prospect_name,
            "prospect_role": prospect_role,
            "prospect_company": prospect_company,
            "success_criteria": success_criteria,
            "common_mistakes": common_mistakes,
            "transcript_text": transcript_text,
            "duration_seconds": duration_seconds,
            "pass_threshold": pass_threshold,
            "coach_voice_rules": (
                f"{COACH_FULL_CONTRACT.strip()}\n\n{COACH_VOICE_RULES.strip()}"
            ),
        },
    )


def render_mentor_system_prompt(
    *,
    stage_title: str,
    score: int,
    passed: bool,
    strengths_text: str,
    weaknesses_text: str,
    moments_text: str,
    next_text: str,
) -> str:
    return render_prompt(
        "hatch/arena/mentor_system.j2",
        {
            "stage_title": stage_title,
            "score": score,
            "pass_label": "PASSED" if passed else "DID NOT PASS",
            "strengths_text": strengths_text,
            "weaknesses_text": weaknesses_text,
            "moments_text": moments_text,
            "next_text": next_text,
            "coach_voice_rules": (
                f"{COACH_FULL_CONTRACT.strip()}\n\n{COACH_VOICE_RULES.strip()}"
            ),
        },
    )
