"""Hatch course / lesson generation prompts."""

from __future__ import annotations

import re
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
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
    return render_prompt("hatch/generation/screen_system.j2", {"new_hire": new_hire})


def dna_bundle_enhancement_extra(module_title: str) -> str:
    return (
        f"Enhance every lesson block for module «{module_title}» using Company DNA. "
        "Preserve JSON keys and structure; replace generic template text with company-specific "
        "copy, buyer scenarios, and objection language. Include good/bad example cards where "
        "the block is an examples lesson. "
        f"{module_framework()}"
    )


def custom_course_llm_extra() -> str:
    return (
        "Write as the senior rep persona. Ground every lesson in Company DNA. "
        f"{module_framework()}\n{custom_course_generation_rules()}"
    )
