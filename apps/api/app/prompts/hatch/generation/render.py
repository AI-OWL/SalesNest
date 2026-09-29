"""Hatch course / lesson generation prompts."""

from __future__ import annotations

import re
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.prompts.coach.coach_voice import (
    COACH_EXAMPLE_WHY,
    COACH_FULL_CONTRACT,
    COACH_VOICE_QUIZ_FEEDBACK,
)
from app.prompts.loader import load_text, render_prompt


def _parse_company_and_industry(ctx: str) -> tuple[str, str]:
    company = "this company"
    industry = "their industry"
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            company = line.replace("COMPANY:", "").strip() or company
        elif line.startswith("INDUSTRY:"):
            industry = line.replace("INDUSTRY:", "").strip() or industry
    return company, industry


def module_framework() -> str:
    return load_text("hatch/generation/module_framework.j2")


def new_hire_generation_rules() -> str:
    return load_text("hatch/generation/new_hire_rules.j2")


def custom_course_generation_rules() -> str:
    return load_text("hatch/generation/custom_course_rules.j2")


def build_senior_rep_persona(organization_id: UUID) -> str:
    """Company-grounded Hatch Coach author voice (includes hatch/tutor persona)."""
    ctx = build_full_generation_context(organization_id)
    company, industry = _parse_company_and_industry(ctx)
    industry_clean = re.sub(r"\s+", " ", industry).strip() or "B2B sales"
    return render_prompt(
        "hatch/generation/senior_rep_persona.j2",
        {"company": company, "industry": industry_clean},
    )


def planner_system_prompt(*, new_hire: bool = False) -> str:
    return render_prompt("hatch/generation/planner_system.j2", {"new_hire": new_hire})


def screen_system_prompt(*, new_hire: bool = False) -> str:
    return render_prompt(
        "hatch/generation/screen_system.j2",
        {
            "new_hire": new_hire,
            "coach_full_contract": COACH_FULL_CONTRACT.strip(),
        },
    )


def dna_bundle_enhancement_extra(module_title: str) -> str:
    return (
        f"Enhance every lesson block for module «{module_title}» using Company Information. "
        "Preserve JSON keys and structure; replace generic template text with company-specific "
        "copy, buyer scenarios, and objection language. Include good/bad example cards where "
        "the block is an examples lesson. "
        "Write as Hatch Coach: explain, guide when wrong, appreciate when correct. "
        f"{COACH_FULL_CONTRACT.strip()}\n"
        f"{COACH_VOICE_QUIZ_FEEDBACK.strip()}\n"
        f"{module_framework()}"
    )


def custom_course_llm_extra() -> str:
    return (
        "Write as Hatch Coach. Ground every lesson in Company Information. "
        "Teach behavior: explain the why, guide when wrong, appreciate when correct. "
        f"{COACH_FULL_CONTRACT.strip()}\n"
        f"{COACH_VOICE_QUIZ_FEEDBACK.strip()}\n"
        f"{COACH_EXAMPLE_WHY.strip()}\n"
        f"{module_framework()}\n{custom_course_generation_rules()}"
    )


def pre_assessment_grounding_prompt(
    *,
    taught_points: list,
    block_type: str = "",
) -> str:
    return render_prompt(
        "hatch/generation/pre_assessment_grounding.j2",
        {"taught_points": taught_points, "block_type": block_type},
    )


def post_read_check_prompt(
    *,
    lesson_title: str,
    module_title: str,
    lesson_text: str,
    company_context: str = "",
) -> str:
    return render_prompt(
        "hatch/generation/post_read_check.j2",
        {
            "lesson_title": lesson_title,
            "module_title": module_title,
            "lesson_text": lesson_text,
            "company_context": company_context,
        },
    )
