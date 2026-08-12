"""
Map free-text or preset industry labels to canonical SalesNest industry_context IDs.
Used at onboarding completion; keeps platform (Training Hub, Hatch, scenarios) aligned.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Final

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# Must stay in sync with frontend `INDUSTRY_CONTEXTS` ids (industryContextStore.ts)
VALID_INDUSTRY_IDS: Final[tuple[str, ...]] = (
    "automobile",
    "real_estate",
    "saas_b2b",
    "financial_services",
    "healthcare",
    "recruitment",
)

_ID_ALIASES: dict[str, str] = {
    "cardealership": "automobile",
    "cardealer": "automobile",
    "autodealer": "automobile",
    "automotive": "automobile",
    "auto": "automobile",
    "cars": "automobile",
    "dealership": "automobile",
    "saas": "saas_b2b",
    "b2b": "saas_b2b",
    "software": "saas_b2b",
    "realestate": "real_estate",
    "property": "real_estate",
    "finance": "financial_services",
    "banking": "financial_services",
    "insurance": "financial_services",
    "fintech": "financial_services",
    "medical": "healthcare",
    "pharma": "healthcare",
    "staffing": "recruitment",
    "hiring": "recruitment",
    "talent": "recruitment",
}


def _normalize_token(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def resolve_industry_to_context(raw: str) -> tuple[str, str]:
    """
    Returns (industry_id, display_label).
    Falls back to heuristic + LLM; never raises — defaults to automobile.
    """
    text = (raw or "").strip()
    if not text:
        return "automobile", "Automotive"

    # Quick alias match on full string
    slug = _normalize_token(text)
    if slug in _ID_ALIASES:
        iid = _ID_ALIASES[slug]
        return iid, _default_label(iid)
    for key, iid in _ID_ALIASES.items():
        if key in slug or slug in key:
            return iid, _default_label(iid)

    # Keyword heuristics
    lower = text.lower()
    if any(w in lower for w in ("auto", "car", "dealership", "vehicle", "kia", "oem")):
        return "automobile", text[:80] or "Automotive"
    if any(w in lower for w in ("real estate", "property", "listing", "mortgage")):
        return "real_estate", text[:80] or "Real Estate"
    if any(w in lower for w in ("saas", "software", "b2b", "cloud")):
        return "saas_b2b", text[:80] or "B2B SaaS"
    if any(w in lower for w in ("bank", "finance", "wealth", "credit", "loan")):
        return "financial_services", text[:80] or "Financial Services"
    if any(w in lower for w in ("health", "medical", "clinic", "patient")):
        return "healthcare", text[:80] or "Healthcare"
    if any(w in lower for w in ("recruit", "staffing", "talent", "hiring")):
        return "recruitment", text[:80] or "Recruitment"

    if settings.OPENAI_API_KEY:
        try:
            return _resolve_with_openai(text)
        except Exception as e:
            logger.warning("OpenAI industry resolution failed: %s", type(e).__name__)

    return "automobile", text[:120]


def onboarding_industry_context_id(onboarding_data: object) -> str:
    """
    Canonical industry_context id (underscores) from profile onboarding JSON.

    Same inputs as playground hub resolution: prefers explicit industry_context /
    industry_id, then legacy industries[] via resolve_industry_to_context.
    Default: automobile.

    Used by GET /api/user/industry-context so the dashboard vertical matches
    predefined scenario packs (legacy profiles often have industries[] only).
    """
    if not onboarding_data or not isinstance(onboarding_data, dict):
        return "automobile"
    od = onboarding_data
    raw = str(od.get("industry_context") or od.get("industry_id") or "").strip().lower()
    if raw:
        return raw.replace("-", "_")
    industries = od.get("industries") or []
    if industries:
        # Use only the first (primary) industry — joining all industries causes
        # secondary industries to match before the primary (e.g. "Real Estate, SaaS"
        # matches saas_b2b before real_estate because saas keyword appears first)
        primary = industries[0] if isinstance(industries, list) else str(industries)
        ind_id, _ = resolve_industry_to_context(primary)
        return ind_id
    return "automobile"


def _default_label(industry_id: str) -> str:
    labels = {
        "automobile": "Automotive",
        "real_estate": "Real Estate",
        "saas_b2b": "B2B SaaS",
        "financial_services": "Financial Services",
        "healthcare": "Healthcare",
        "recruitment": "Recruitment",
    }
    return labels.get(industry_id, industry_id.replace("_", " ").title())


def _resolve_with_openai(text: str) -> tuple[str, str]:
    """Single JSON call — maps arbitrary industry description to one valid id."""
    system = (
        "You classify the user's selling industry for a sales-training platform. "
        f"Choose exactly one industry_id from: {list(VALID_INDUSTRY_IDS)}. "
        'Return JSON only: {"industry_id": string, "display_label": string} '
        "display_label is a short human label (max 60 chars) reflecting their wording."
    )
    user = f"Industry description: {text}"
    with httpx.Client(timeout=20.0) as client:
        r = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.1,
            },
        )
        r.raise_for_status()
        content = r.json()["choices"][0]["message"]["content"] or "{}"
        data = json.loads(content)
        iid = str(data.get("industry_id", "")).strip().lower()
        label = str(data.get("display_label", "")).strip() or _default_label(iid)
        if iid not in VALID_INDUSTRY_IDS:
            return "automobile", label[:120]
        return iid, label[:120]
