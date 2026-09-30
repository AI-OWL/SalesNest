"""
Generate Module 2 — Your Role and Impact screens from Company Information + role/KPI pedagogy.

One structured LLM call produces lessons, examples, quizzes, and certification;
falls back to wireframe-aligned heuristics when LLM fails.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json
from hatch.coach_voice import COACH_FULL_CONTRACT, COACH_QUIZ_FEEDBACK

logger = logging.getLogger(__name__)

ROLE_IMPACT_BLOCK_TYPES = frozenset(
    {
        "read_role_understanding",
        "read_role_examples",
        "read_role_business_impact",
        "read_role_performance",
        "read_role_kpi_examples",
        "quiz",
        "module_assessment",
    }
)

_BUNDLE_CACHE: Dict[str, Dict[str, Any]] = {}


def _company_name(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def _heuristic_understanding() -> Dict[str, Any]:
    return {
        "title": "Lesson 1 — Understanding Your Role",
        "lessonLabel": "Lesson 1",
        "adminCustomizationArea": True,
        "columns": [
            {
                "heading": "Your Role On The Team",
                "explainLabel": "Explain:",
                "explainItems": [
                    "the rep's position",
                    "daily responsibilities",
                    "expectations",
                    "overall purpose within the company",
                ],
                "body": "Admins can customize how this role is described for your team.",
                "adminCustomizationArea": True,
            },
            {
                "heading": "What Your Role Is Responsible For",
                "explainLabel": "Explain:",
                "explainItems": [
                    "customer interaction expectations",
                    "communication responsibilities",
                    "pipeline responsibilities",
                    "activity expectations",
                ],
                "body": "Connect responsibilities to measurable behaviors on calls and in CRM.",
                "adminCustomizationArea": True,
            },
            {
                "heading": "Your Role In The Customer Experience",
                "explainLabel": "Explain:",
                "explainItems": [
                    "how sales reps influence customer perception",
                    "trust building",
                    "communication quality",
                    "overall experience",
                ],
                "body": "Every touchpoint shapes how buyers feel about the company.",
                "adminCustomizationArea": True,
            },
        ],
    }


def _heuristic_role_examples(name: str) -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 1",
        "adminCustomizationArea": True,
        "cards": [
            {
                "topic": "Explaining your role",
                "prospectQuestion": "What is your role within the company?",
                "goodResponse": (
                    "My role is to communicate with prospects, understand their needs, and help "
                    f"guide them through the sales process while professionally representing {name}."
                ),
                "goodWhyItems": ["clear", "professional", "confident", "customer-focused"],
                "badResponse": "My job is basically to call people and try to get deals.",
                "badWhyItems": [
                    "lacks professionalism",
                    "unclear",
                    "too simplistic",
                    "doesn't communicate value or responsibility",
                ],
            },
        ],
    }


def _heuristic_business_impact() -> Dict[str, Any]:
    return {
        "title": "Lesson 2 — How Your Role Impacts the Business",
        "lessonLabel": "Lesson 2",
        "adminCustomizationArea": True,
        "columns": [
            {
                "heading": "Every Interaction Matters",
                "explainLabel": "Explain:",
                "explainItems": [
                    "how each conversation shapes customer perception",
                    "company reputation",
                    "customer trust",
                ],
                "body": "Buyers remember how you show up, not just what you sell.",
            },
            {
                "heading": "Your Actions Affect Customer Experience",
                "explainLabel": "Explain:",
                "explainItems": [
                    "responsiveness",
                    "professionalism",
                    "follow-up",
                    "communication quality",
                    "accountability",
                ],
                "body": "Consistency beats occasional heroics.",
            },
            {
                "heading": "Sales Impacts Company Growth",
                "explainLabel": "Explain:",
                "explainItems": [
                    "how sales activity drives company growth",
                    "how communication impacts customer relationships",
                    "how consistency affects performance",
                ],
                "body": "Your pipeline is the leading indicator of revenue.",
            },
        ],
    }


def _heuristic_performance() -> Dict[str, Any]:
    return {
        "title": "Lesson 3 — How Performance Is Measured",
        "lessonLabel": "Lesson 3",
        "adminCustomizationArea": True,
        "learningContentHeading": "Learning Content",
        "learningContentItems": [
            "how reps are evaluated",
            "what metrics matter",
            "what success looks like operationally",
        ],
        "body": (
            "Performance is more than closed deals. Examples may include activity, appointments, "
            "conversations, conversion rates, professionalism, follow-up consistency, pipeline "
            "management, and customer experience."
        ),
        "sections": [
            {
                "heading": "Inputs vs Outputs",
                "items": [
                    "Leading indicators: calls made, conversations, follow-ups, appointments booked",
                    "Lagging indicators: revenue, closed deals, conversion rates",
                ],
                "body": "Great reps focus on the inputs. When times are rough, lean back on your inputs.",
            },
            {
                "heading": "Consistency Matters",
                "items": [
                    "consistent activity",
                    "professionalism",
                    "preparation",
                    "communication quality",
                ],
                "body": "Strong performance is built over time.",
            },
        ],
    }


def _heuristic_kpi_examples() -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 3",
        "adminCustomizationArea": True,
        "cards": [
            {
                "topic": "Strong KPI example",
                "prospectQuestion": "What does good performance look like?",
                "goodResponse": (
                    "Daily: 80 outbound calls, 20 conversations, 5 follow-ups, 2 appointments booked. "
                    "Weekly: CRM updated daily, under 5-minute lead response, 90% attendance."
                ),
                "goodWhyItems": ["specific", "measurable", "actionable", "process accountability"],
                "badResponse": "Just close more deals.",
                "badWhyItems": [
                    "unclear expectations",
                    "not measurable",
                    "no process accountability",
                    "no activity standards",
                ],
            },
        ],
    }


def _heuristic_quiz() -> Dict[str, Any]:
    return {
        "question": "When a manager asks you to explain your role, what is the best approach?",
        "options": [
            "Describe your responsibilities, customer impact, and how you contribute to growth",
            "Say you make calls and try to close deals",
            "Avoid specifics and change the subject",
            "List internal tools you use",
        ],
        "correctIndex": 0,
        "feedbackRight": "Why this is correct: clarity about scope and impact shows how you help buyers, not just what your title is.",
        "feedbackWrong": "Why that is wrong: vague or internal framing skips the buyer. Lead with scope, impact, and how you show up for them.",
    }


def _heuristic_assessment(name: str) -> Dict[str, Any]:
    return {
        "moduleTitle": "Your Role and Impact",
        "scenarioTitle": "Your Role and Impact — live voice certification",
        "prospectName": "Taylor",
        "prospectRole": "Prospective buyer",
        "scenarioBrief": (
            "You're calling a prospective buyer who wants to understand your role. "
            "Explain what you do, how your work impacts customers, and what good "
            "performance looks like — with concrete examples if they push for clarity."
        ),
        "objectives": [
            "Explain role and responsibilities clearly",
            "Connect role to customer experience and business impact",
            "Demonstrate understanding of performance expectations",
        ],
        "certificationQuestions": [
            "What is your role within the company?",
            "How does your role impact the customer experience?",
            "What does good performance look like in your position?",
        ],
        "mustExplain": [
            "Role and responsibilities",
            "Customer impact",
            "Performance awareness",
        ],
        "aiEvaluates": [
            "Communication clarity",
            "Operational understanding",
            "Role readiness",
            "Professionalism",
            "Confidence",
        ],
        "passingScore": 65,
        "durationSeconds": 300,
        "botBehaviors": [
            "ask_follow_up_questions",
            "suggest_simplification",
            "redirect_unclear_explanations",
        ],
    }


async def generate_role_impact_bundle(organization_id: UUID) -> Dict[str, Any]:
    cache_key = str(organization_id)
    if cache_key in _BUNDLE_CACHE:
        return _BUNDLE_CACHE[cache_key]

    full_ctx = build_full_generation_context(organization_id)
    name = _company_name(full_ctx)

    bundle: Dict[str, Any] = {
        "read_role_understanding": _heuristic_understanding(),
        "read_role_examples": _heuristic_role_examples(name),
        "read_role_business_impact": _heuristic_business_impact(),
        "read_role_performance": _heuristic_performance(),
        "read_role_kpi_examples": _heuristic_kpi_examples(),
        "quiz": _heuristic_quiz(),
        "module_assessment": _heuristic_assessment(name),
    }

    from app.prompts.hatch.lessons.render import lesson_writer_system

    system = lesson_writer_system("role_impact")

    user = f"""Company Information:
{full_ctx[:10000]}

Return JSON matching this structure:
{{
  "understanding": {{ "columns": [3 columns: Your Role On The Team, What Your Role Is Responsible For, Your Role In The Customer Experience] }},
  "roleExamples": {{ "cards": [{{ "prospectQuestion": "What is your role within the company?", "goodResponse": "...", "goodWhyItems": [], "badResponse": "...", "badWhyItems": [] }}] }},
  "businessImpact": {{ "columns": [3 columns: Every Interaction Matters, Your Actions Affect Customer Experience, Sales Impacts Company Growth] }},
  "performance": {{
    "learningContentItems": ["how reps are evaluated", "metrics", "success"],
    "body": "paragraph on performance",
    "sections": [{{ "heading": "Inputs vs Outputs", "items": [], "body": "" }}, {{ "heading": "Consistency Matters", "items": [], "body": "" }}]
  }},
  "kpiExamples": {{ "cards": [strong vs weak KPI example] }},
  "quiz": {{ "question", "options": [4], "correctIndex", "feedbackRight", "feedbackWrong" }},
  "certification": {{
    "scenarioBrief", "objectives", "certificationQuestions", "prospectName", "prospectRole",
    "mustExplain", "aiEvaluates"
  }}
}}

CERTIFICATION scenarioBrief MUST address the sales-rep trainee ("You're calling a buyer who…"),
never the bot ("You are a buyer evaluating…"). Keep it scoped to role / impact / performance.

{COACH_FULL_CONTRACT}

{COACH_QUIZ_FEEDBACK}
"""

    try:
        parsed = await openai_chat_json(system, user, temperature=0.28, timeout=90.0)
        if isinstance(parsed, dict):
            _merge_bundle(bundle, parsed, name)
    except Exception as e:
        logger.warning("Role impact bundle LLM failed, using heuristics: %s", e)

    from app.llm_guardrails import deliver_module_quiz

    bundle["quiz"] = deliver_module_quiz(bundle.get("quiz") or {}, topic=name)

    _BUNDLE_CACHE[cache_key] = bundle
    return bundle


def clear_role_impact_bundle_cache(organization_id: Optional[UUID] = None) -> None:
    if organization_id is None:
        _BUNDLE_CACHE.clear()
    else:
        _BUNDLE_CACHE.pop(str(organization_id), None)


def _merge_bundle(bundle: Dict[str, Any], parsed: dict, name: str) -> None:
    u = parsed.get("understanding")
    if isinstance(u, dict) and isinstance(u.get("columns"), list) and len(u["columns"]) >= 2:
        bundle["read_role_understanding"] = {
            "title": "Lesson 1 — Understanding Your Role",
            "lessonLabel": "Lesson 1",
            "adminCustomizationArea": True,
            "columns": [
                {**c, "adminCustomizationArea": True}
                for c in u["columns"][:3]
                if isinstance(c, dict)
            ],
        }

    ex = parsed.get("roleExamples")
    if isinstance(ex, dict) and isinstance(ex.get("cards"), list) and ex["cards"]:
        bundle["read_role_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 1",
            "adminCustomizationArea": True,
            "cards": ex["cards"][:2],
        }

    bi = parsed.get("businessImpact")
    if isinstance(bi, dict) and isinstance(bi.get("columns"), list) and len(bi["columns"]) >= 2:
        bundle["read_role_business_impact"] = {
            "title": "Lesson 2 — How Your Role Impacts the Business",
            "lessonLabel": "Lesson 2",
            "adminCustomizationArea": True,
            "columns": [
                {**c, "adminCustomizationArea": True}
                for c in bi["columns"][:3]
                if isinstance(c, dict)
            ],
        }

    perf = parsed.get("performance")
    if isinstance(perf, dict):
        base = dict(bundle["read_role_performance"])
        items = perf.get("learningContentItems")
        if isinstance(items, list) and items:
            base["learningContentItems"] = [str(x).strip() for x in items[:6]]
        if isinstance(perf.get("body"), str) and perf["body"].strip():
            base["body"] = perf["body"].strip()
        if isinstance(perf.get("sections"), list) and perf["sections"]:
            base["sections"] = perf["sections"][:2]
        bundle["read_role_performance"] = base

    kpi = parsed.get("kpiExamples")
    if isinstance(kpi, dict) and isinstance(kpi.get("cards"), list) and kpi["cards"]:
        bundle["read_role_kpi_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 3",
            "adminCustomizationArea": True,
            "cards": kpi["cards"][:2],
        }

    qz = parsed.get("quiz")
    if isinstance(qz, dict) and qz.get("question") and isinstance(qz.get("options"), list):
        bundle["quiz"] = {
            "question": str(qz["question"]).strip(),
            "options": [str(o).strip() for o in qz["options"][:4]],
            "correctIndex": int(qz.get("correctIndex") or 0),
            "feedbackRight": str(qz.get("feedbackRight") or "").strip(),
            "feedbackWrong": str(qz.get("feedbackWrong") or "").strip(),
        }

    cert = parsed.get("certification")
    if isinstance(cert, dict):
        from hatch.module_assessment.scope_guard import (
            guard_assessment_llm_fields,
            lock_assessment_payload_to_company,
        )

        base = dict(bundle["module_assessment"])
        guarded = guard_assessment_llm_fields(
            "role_impact",
            candidate_brief=str(cert["scenarioBrief"]).strip() if cert.get("scenarioBrief") else None,
            fallback_brief=str(base.get("scenarioBrief") or ""),
            candidate_objectives=cert.get("objectives") if isinstance(cert.get("objectives"), list) else None,
            fallback_objectives=list(base.get("objectives") or []),
            candidate_questions=(
                cert.get("certificationQuestions")
                if isinstance(cert.get("certificationQuestions"), list)
                else None
            ),
            fallback_questions=list(base.get("certificationQuestions") or []),
            company_name=name,
        )
        base["scenarioBrief"] = guarded["scenarioBrief"]
        if guarded["objectives"]:
            base["objectives"] = guarded["objectives"]
        if guarded["certificationQuestions"]:
            base["certificationQuestions"] = guarded["certificationQuestions"]
        for key in ("prospectName", "prospectRole"):
            if cert.get(key):
                base[key] = str(cert[key]).strip()
        for key in ("mustExplain", "aiEvaluates"):
            arr = cert.get(key)
            if isinstance(arr, list) and arr:
                base[key] = [str(x).strip() for x in arr[:8]]
        bundle["module_assessment"] = lock_assessment_payload_to_company(base, "Your Role and Impact", name)


async def payload_for_role_impact_block(
    organization_id: UUID,
    block_type: str,
) -> Optional[Dict[str, Any]]:
    if block_type not in ROLE_IMPACT_BLOCK_TYPES:
        return None
    bundle = await generate_role_impact_bundle(organization_id)
    return bundle.get(block_type)
