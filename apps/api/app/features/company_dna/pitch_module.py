"""
Module 4 — Your Pitch: intro overview grounded in Company Information + approved messaging.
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

_PITCH_MODULE_PATTERNS = re.compile(r"(your\s+pitch|^pitch\b)", re.I)


def is_pitch_module(module_title: str) -> bool:
    t = (module_title or "").strip()
    if not t:
        return False
    if _PITCH_MODULE_PATTERNS.search(t):
        return True
    return t.lower() == "your pitch"


def _company_name(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def _heuristic_intro(name: str) -> Dict[str, Any]:
    learn = [
        "creating strong first impressions",
        "introducing yourself naturally",
        "explaining value clearly",
        "building curiosity and engagement",
        "communicating confidently without sounding scripted",
    ]
    return {
        "title": "Your",
        "titleAccent": "Pitch",
        "subtitle": f"Open strong and earn the conversation — grounded in {name}'s Company Information.",
        "body": (
            "In this module you'll practice introducing yourself, stating value in buyer "
            "language, and opening conversations that feel natural—not scripted."
        ),
        "floorLabel": "Pitch readiness",
        "missionTitle": "In this module, you'll learn:",
        "objectives": [
            {"num": f"{i + 1:02d}", "text": text, "tag": ""} for i, text in enumerate(learn[:5])
        ],
        "reward": {
            "icon": "🎙",
            "label": "Certification preview",
            "text": (
                "Live AI certification where you pitch the company in multiple "
                "conversation scenarios."
            ),
        },
        "accentColor": "cyan",
        "companyOverview": {
            "learnHeading": "In this module, you'll learn:",
            "learnItems": learn,
            "outcomesHeading": "By the end of this module you should be able to:",
            "outcomes": [
                "open conversations with confidence",
                "explain value clearly and concisely",
                "adapt tone and pacing to the buyer",
                "keep the pitch customer-focused",
            ],
            "certificationHeading": "Certification preview",
            "certificationIntro": (
                "At the end of this module, reps complete a live AI certification where they "
                "pitch the company in multiple conversation scenarios."
            ),
            "certificationCriteriaHeading": "The AI will evaluate:",
            "certificationCriteria": [
                "confidence",
                "pacing",
                "tonality",
                "professionalism",
                "clarity",
                "engagement",
                "adaptability",
            ],
        },
    }


async def build_pitch_intro_payload(
    organization_id: UUID,
    *,
    company_name: str | None = None,
) -> Dict[str, Any]:
    ctx = build_full_generation_context(organization_id)
    name = (company_name or "").strip() or _company_name(ctx)

    if not (settings.OPENAI_API_KEY or "").strip():
        return _heuristic_intro(name)

    system = """You write Module 4 (Your Pitch) overview for sales onboarding.
Return ONLY valid JSON. Use Company Information for product/value specifics."""
    user = f"""Company Information:
{ctx[:10000]}

Return JSON:
{{
  "subtitle": "one sentence",
  "body": "2 sentences",
  "learnItems": ["5 bullets from module goals"],
  "outcomes": ["4 capability bullets"],
  "certificationIntro": "live AI pitch certification across scenarios"
}}"""

    try:
        parsed = await openai_chat_json(system, user, temperature=0.25, timeout=45.0)
        if not isinstance(parsed, dict):
            raise ValueError("non-object")
        base = _heuristic_intro(name)
        ov = base["companyOverview"]
        for key, target in (("learnItems", "learnItems"), ("outcomes", "outcomes")):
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
        logger.warning("pitch intro LLM failed: %s", e)
        return _heuristic_intro(name)
