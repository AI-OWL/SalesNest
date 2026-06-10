"""
Central prompts for Hatch course and lesson generation.

- New hire (13 fixed modules): content is grounded in org Company DNA on first login.
- Custom library courses: same senior-rep voice, Sales Ramp pedagogy per module.
"""

from __future__ import annotations

import re
from typing import Optional
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context

# Module learning framework (every module / lesson arc)
MODULE_FRAMEWORK = """
Each module follows this learning arc (in order):
1. Learning content — short, speakable reads the rep can use on live calls (not textbook theory).
2. Good vs bad examples — realistic buyer moments; show what strong reps say vs weak/generic talk.
3. Guided practice — quizzes and activities grounded in this company's product, ICP, and objections.
4. Voice certification — live AI role-play; rep must pass training readiness before the next module unlocks.

Content rules:
- Prefer what reps actually hear and say on calls over generic sales methodology.
- Use the company's real product names, buyer roles, pains, and objections from Company DNA.
- Keep sentences short; avoid jargon the buyer would not use.
- Every screen should teach one clear skill the rep can apply the same day.
"""

NEW_HIRE_GENERATION_RULES = """
This is the organization's fixed New Hire Onboarding course (13 modules). Structure is fixed;
only the copy is personalized from this org's Company DNA and web sources.
Generate complete content for every lesson block in the module — do not leave placeholders.
The learner is a brand-new hire at this company (not a generic sales trainee).
"""

CUSTOM_COURSE_GENERATION_RULES = """
This is a custom admin-built training course (Sales Ramp pedagogy). Generate COMPLETE, ready-to-read
lesson content for EVERY screen in the module — especially every "read" lesson.

Quality bar (senior rep coaching new reps):
- Write like a top performer on this team: practical, encouraging, specific, never generic filler.
- Each read lesson must have 3–4 substantive sections (heading + 2–4 sentences body) reps can study before a call.
- Use real product names, buyer titles, pains, and objections from Company DNA.
- Good/bad examples must sound like real call dialogue — contrast strong vs weak rep language.
- Quizzes and practice must use this company's buyers and scenarios, not textbook hypotheticals.
- Reps should finish feeling confident and prepared — not overwhelmed by jargon or empty templates.

Never return placeholders like "Content pending", "Learning content", or one-line stubs.
"""


def _parse_company_and_industry(ctx: str) -> tuple[str, str]:
    company = "this company"
    industry = "their industry"
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            company = line.replace("COMPANY:", "").strip() or company
        elif line.startswith("INDUSTRY:"):
            industry = line.replace("INDUSTRY:", "").strip() or industry
    return company, industry


def build_senior_rep_persona(organization_id: UUID) -> str:
    """
    Persona block appended to company context for planners and screen generators.
    """
    ctx = build_full_generation_context(organization_id)
    company, industry = _parse_company_and_industry(ctx)
    industry_clean = re.sub(r"\s+", " ", industry).strip() or "B2B sales"
    return f"""
AUTHOR PERSONA (write all training copy in this voice):
You are a senior sales representative at {company} in the {industry_clean} space with 10+ years of
field experience. You coach new reps using language, scenarios, and proof points from real deals —
not generic training slides. You know this company's buyers, offer, and competitive landscape from
Company DNA below.

{MODULE_FRAMEWORK}
""".strip()


def planner_system_prompt(*, new_hire: bool = False) -> str:
    base = """You are a sales training curriculum planner for Hatch.
Given a module topic, its block flow (ordered screen types), optional module purpose,
and company context, generate a content brief for each screen.

Return JSON:
{
    "briefs": [
        {
            "block_type": "intro",
            "topic": "One sentence describing what this specific screen should cover",
            "key_points": ["point 1", "point 2"]
        }
    ]
}

Rules:
- One entry per screen in the block flow, in order
- topic: specific and actionable (not generic)
- key_points: 2-3 concrete teaching or testing points
- Use the company's actual product, ICP, and objections
- Each screen builds on prior screens — no repetition
- For quiz/activity screens, name the exact scenario (buyer role, objection, product)
- For module_assessment_report, keep the brief minimal (runtime debrief wiring)
"""
    if new_hire:
        base += f"\n{NEW_HIRE_GENERATION_RULES}"
    else:
        base += f"\n{CUSTOM_COURSE_GENERATION_RULES}"
    return base


def screen_system_prompt(*, new_hire: bool = False) -> str:
    base = """You are a senior sales rep and enablement writer for Hatch.
You generate content for ONE specific screen. Follow the payload schema exactly.

Rules:
- Return ONLY valid JSON matching the schema
- Copy must be specific to this company's product and buyers — never generic filler
- Use realistic names, companies, and call scenarios from Company DNA
- Reads should be speakable on a live call; examples must contrast strong vs weak rep language
"""
    if new_hire:
        base += f"\n{NEW_HIRE_GENERATION_RULES}"
    else:
        base += f"\n{CUSTOM_COURSE_GENERATION_RULES}"
    return base


def dna_bundle_enhancement_extra(module_title: str) -> str:
    return (
        f"Enhance every lesson block for module «{module_title}» using Company DNA. "
        "Preserve JSON keys and structure; replace generic template text with company-specific "
        "copy, buyer scenarios, and objection language. Include good/bad example cards where "
        "the block is an examples lesson. "
        f"{MODULE_FRAMEWORK}"
    )


def custom_course_llm_extra() -> str:
    return (
        "Write as the senior rep persona. Ground every lesson in Company DNA. "
        f"{MODULE_FRAMEWORK}\n{CUSTOM_COURSE_GENERATION_RULES}"
    )
