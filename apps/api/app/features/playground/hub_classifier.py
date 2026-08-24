"""
Training Hub vertical classification — mirrors frontend `trainingHubCatalog.ts`
so backend can tell whether scenario tags belong to a user's hub.
"""

from __future__ import annotations

from typing import List, Set

# --- helpers (aligned with TS normTags / tagSet) ---


def _norm_tags(tags: List[str]) -> Set[str]:
    return {str(t).lower().strip() for t in (tags or []) if str(t).strip()}


def _is_automobile(t: Set[str]) -> bool:
    return bool(
        "automobile" in t
        or "automotive" in t
        or "dealership" in t
        or "fleet" in t
        or ("b2b" in t and "fleet" in t)
    )


def _has_conflicting_vertical(t: Set[str]) -> bool:
    verticals = (
        "saas",
        "b2b",
        "fintech",
        "finance-vertical",
        "insurance",
        "healthcare",
        "healthcare-it",
        "medical",
        "hospital",
        "retail",
        "ecommerce",
        "recruiting",
        "staffing",
        "hr-tech",
        "talent",
    )
    return any(x in t for x in verticals)


def _is_real_estate_industry(tags: List[str]) -> bool:
    """RE-specific tags only — bare buyer/first-time/lead also appear on auto cards."""
    t = _norm_tags(tags)
    if _is_automobile(t):
        return False
    if _has_conflicting_vertical(t):
        return False
    re_hints = (
        "real-estate",
        "investor",
        "listing",
        "commercial-re",
        "commercial-leasing",
        "office-leasing",
        "property-management",
        "landlord",
        "tenant",
        "hoa",
        "staging",
        "wholesaler",
        "wholesale",
        "assignment",
        "contract-assignment",
        "distressed",
        "off-market",
        "real-estate-finance",
    )
    return any(x in t for x in re_hints)


def _is_saas(tags: List[str]) -> bool:
    t = _norm_tags(tags)
    if _is_automobile(t):
        return False
    return "saas" in t or "b2b" in t or "software" in t or "tech-sales" in t


def _is_insurance(tags: List[str]) -> bool:
    return "insurance" in _norm_tags(tags)


def _is_finance(tags: List[str]) -> bool:
    t = _norm_tags(tags)
    return "fintech" in t or "banking" in t or "finance" in t or "wealth" in t or "lending" in t


def _is_healthcare(tags: List[str]) -> bool:
    t = _norm_tags(tags)
    return (
        "healthcare" in t
        or "healthcare-it" in t
        or "medical" in t
        or "hospital" in t
        or "provider" in t
        or "payer" in t
    )


def _is_retail(tags: List[str]) -> bool:
    t = _norm_tags(tags)
    return "retail" in t or "ecommerce" in t or "consumer-goods" in t or "store" in t


def _is_recruiting(tags: List[str]) -> bool:
    t = _norm_tags(tags)
    return "recruiting" in t or "staffing" in t or "talent" in t or "hr-tech" in t


ADMIN_ASSIGNED_TAG = "admin-assigned"


def is_admin_assigned_tags(tags: List[str]) -> bool:
    return ADMIN_ASSIGNED_TAG in _norm_tags(tags)


def is_org_library_ai_card(tags: List[str]) -> bool:
    """True for Company-DNA generated cards (not archetypes or admin assignments)."""
    t = _norm_tags(tags)
    return ADMIN_ASSIGNED_TAG not in t and "archetype" not in t


def scenario_belongs_hub(tags: List[str], hub_id: str) -> bool:
    """
    Return True if scenario tags belong in the Training Hub category for `hub_id`
    (same ids as frontend TRAINING_HUB_CATEGORIES).
    """
    hid = (hub_id or "automobile").strip().lower()
    if hid == "automobile":
        return _is_automobile(_norm_tags(tags))
    if hid == "real-estate":
        return _is_real_estate_industry(tags)
    if hid == "saas":
        return _is_saas(tags)
    if hid == "insurance":
        return _is_insurance(tags)
    if hid == "finance":
        return _is_finance(tags)
    if hid == "healthcare":
        return _is_healthcare(tags)
    if hid == "retail":
        return _is_retail(tags)
    if hid == "recruiting":
        return _is_recruiting(tags)
    return _is_automobile(_norm_tags(tags))
