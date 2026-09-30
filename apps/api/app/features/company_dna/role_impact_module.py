"""
Your Role and Impact — Module 2 intro (overview) grounded in Company Information + role expectations.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List
from uuid import UUID

from app.config import settings
from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

_ROLE_IMPACT_PATTERNS = re.compile(
    r"(your\s+role|role\s+and\s+impact|role\s+&\s+impact|understanding\s+your\s+role)",
    re.I,
)


def is_role_impact_module(module_title: str) -> bool:
    t = (module_title or "").strip()
    if not t:
        return False
    if _ROLE_IMPACT_PATTERNS.search(t):
        return True
    return t.lower() in ("your role and impact", "your role & impact")


def _company_name(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def _default_learn_items() -> List[str]:
    return [
        "your role within the company",
        "how your responsibilities impact customers and the business",
        "what is expected from you as a sales rep",
        "how your daily performance contributes to company growth",
        "how to approach your role with professionalism, accountability, and ownership",
    ]


def _default_outcomes() -> List[str]:
    return [
        "clearly explain your role",
        "understand your responsibilities",
        "communicate how your role impacts the customer experience",
        "understand what success looks like in your position",
    ]


def _default_cert_criteria() -> List[str]:
    return [
        "clarity",
        "confidence",
        "professionalism",
        "role understanding",
        "communication flow",
    ]


def _heuristic_intro(name: str, ctx: str) -> Dict[str, Any]:
    learn = _default_learn_items()
    outcomes = _default_outcomes()
    cert = _default_cert_criteria()
    return {
        "title": "Your Role",
        "titleAccent": "and Impact",
        "subtitle": "Grounded in your Company Information and sales ramp expectations.",
        "body": (
            "In this module, you'll connect your day-to-day work to customer outcomes "
            f"and revenue at {name}."
        ),
        "floorLabel": "Understanding your role on the team",
        "missionTitle": "By the end of this module you should be able to:",
        "objectives": [
            {"num": f"{i + 1:02d}", "text": text, "tag": ""} for i, text in enumerate(outcomes[:5])
        ],
        "reward": {
            "icon": "🎙",
            "label": "Certification preview",
            "text": (
                "Live AI voice certification: explain your role and responsibilities "
                "professionally. You'll get feedback on clarity, confidence, and readiness."
            ),
        },
        "accentColor": "cyan",
        "companyOverview": {
            "learnHeading": "In this module, you'll learn:",
            "learnItems": learn,
            "outcomesHeading": "By the end of this module, you should be able to:",
            "outcomes": outcomes,
            "certificationHeading": "Certification preview",
            "certificationIntro": (
                "At the end of this module, you'll complete a live AI voice certification where "
                "you explain your role and responsibilities in a professional and confident way."
            ),
            "certificationCriteriaHeading": "The AI will evaluate:",
            "certificationCriteria": cert,
        },
    }


async def build_role_impact_intro_payload(
    organization_id: UUID,
    *,
    company_name: str | None = None,
) -> Dict[str, Any]:
    ctx = build_full_generation_context(organization_id)
    name = (company_name or "").strip() or _company_name(ctx)

    if not (settings.OPENAI_API_KEY or "").strip():
        return _heuristic_intro(name, ctx)

    system = """You write Module 2 (Your Role and Impact) overview copy for sales onboarding.
Return ONLY valid JSON. Use company context for specifics. Sound like enablement, not generic AI."""
    user = f"""Company Information CONTEXT:
{ctx[:10000]}

Return JSON:
{{
  "subtitle": "one sentence",
  "body": "2 sentences welcoming the rep to Module 2",
  "learnItems": ["5 bullets from the module goals"],
  "outcomes": ["4 capability bullets"],
  "certificationIntro": "voice certification on explaining role",
  "certificationCriteria": ["clarity", "confidence", "professionalism", "role understanding", "communication flow"]
}}"""

    try:
        parsed = await openai_chat_json(system, user, temperature=0.25, timeout=45.0)
        if not isinstance(parsed, dict):
            raise ValueError("non-object")
        base = _heuristic_intro(name, ctx)
        ov = base["companyOverview"]
        for key, target in (
            ("learnItems", "learnItems"),
            ("outcomes", "outcomes"),
            ("certificationCriteria", "certificationCriteria"),
        ):
            arr = parsed.get(key)
            if isinstance(arr, list) and len(arr) >= 3:
                ov[target] = [str(x).strip() for x in arr[:6] if str(x).strip()]
        if isinstance(parsed.get("outcomes"), list):
            base["objectives"] = [
                {"num": f"{i + 1:02d}", "text": text, "tag": ""}
                for i, text in enumerate(ov["outcomes"])
            ]
        for key in ("subtitle", "body", "certificationIntro"):
            val = parsed.get(key)
            if isinstance(val, str) and val.strip():
                if key == "certificationIntro":
                    ov["certificationIntro"] = val.strip()
                else:
                    base[key] = val.strip()
        return base
    except Exception as e:
        logger.warning("role impact intro LLM failed: %s", e)
        return _heuristic_intro(name, ctx)
