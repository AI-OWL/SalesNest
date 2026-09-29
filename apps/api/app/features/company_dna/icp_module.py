"""
Module 3 — Understanding Your ICP: intro overview grounded in Company Information + ICP profile.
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

_ICP_MODULE_PATTERNS = re.compile(
    r"(understanding\s+your\s+icp|your\s+icp|ideal\s+customer)",
    re.I,
)


def is_icp_module(module_title: str) -> bool:
    t = (module_title or "").strip()
    if not t:
        return False
    if _ICP_MODULE_PATTERNS.search(t):
        return True
    return t.lower() in ("understanding your icp", "understanding the icp")


def _company_name(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def _default_learn_items() -> List[str]:
    return [
        "who the company serves",
        "what problems customers experience",
        "what motivates customers to take action",
        "how to better understand customer behavior during sales conversations",
    ]


def _default_outcomes() -> List[str]:
    return [
        "clearly identify the company's ideal customer",
        "understand common customer pain points",
        "recognize buying motivations",
        "communicate more effectively with different types of customers",
    ]


def _heuristic_intro(name: str) -> Dict[str, Any]:
    learn = _default_learn_items()
    outcomes = _default_outcomes()
    return {
        "title": "Understanding",
        "titleAccent": "Your ICP",
        "subtitle": "Who you sell to — grounded in your Company Information and buyer profile.",
        "body": (
            f"In this module, you'll connect {name}'s ideal customer profile to real "
            "conversations — pain, emotions, and buying motivations."
        ),
        "floorLabel": "Ideal customer profile",
        "missionTitle": "By the end of this module you should be able to:",
        "objectives": [
            {"num": f"{i + 1:02d}", "text": text, "tag": ""} for i, text in enumerate(outcomes[:5])
        ],
        "reward": {
            "icon": "🎯",
            "label": "Certification preview",
            "text": (
                "Live AI certification focused on customer understanding, "
                "customer behavior, and buying psychology."
            ),
        },
        "accentColor": "cyan",
        "companyOverview": {
            "learnHeading": "In this module, you'll learn:",
            "learnItems": learn,
            "learnFooter": (
                "You'll also learn how different customers may think, communicate, "
                "and make buying decisions."
            ),
            "outcomesHeading": "By the end of this module, you should be able to:",
            "outcomes": outcomes,
            "certificationHeading": "Certification preview",
            "certificationIntro": (
                "At the end of this module, you'll complete a live AI certification "
                "focused on customer understanding, customer behavior, and buying psychology."
            ),
            "certificationCriteriaHeading": "The AI will evaluate:",
            "certificationCriteria": [
                "ICP clarity",
                "pain recognition",
                "emotional awareness",
                "motivation listening",
                "professional communication",
            ],
        },
    }


async def build_icp_intro_payload(
    organization_id: UUID,
    *,
    company_name: str | None = None,
) -> Dict[str, Any]:
    ctx = build_full_generation_context(organization_id)
    name = (company_name or "").strip() or _company_name(ctx)

    if not (settings.OPENAI_API_KEY or "").strip():
        return _heuristic_intro(name)

    system = """You write Module 3 (Understanding Your ICP) overview copy for sales onboarding.
Return ONLY valid JSON. Use Company Information and ICP fields for specifics."""
    user = f"""Company Information CONTEXT:
{ctx[:10000]}

Return JSON:
{{
  "subtitle": "one sentence",
  "body": "2 sentences welcoming the rep to Module 3",
  "learnItems": ["4-5 bullets from module goals"],
  "learnFooter": "one sentence on how customers think and decide",
  "outcomes": ["4 capability bullets"],
  "certificationIntro": "voice certification on customer understanding"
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
        for key in ("subtitle", "body", "learnFooter", "certificationIntro"):
            val = parsed.get(key)
            if isinstance(val, str) and val.strip():
                if key == "learnFooter":
                    ov["learnFooter"] = val.strip()
                elif key == "certificationIntro":
                    ov["certificationIntro"] = val.strip()
                else:
                    base[key] = val.strip()
        return base
    except Exception as e:
        logger.warning("ICP intro LLM failed: %s", e)
        return _heuristic_intro(name)
