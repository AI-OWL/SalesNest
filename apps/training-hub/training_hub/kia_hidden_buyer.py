"""
Kia pilot: randomized hidden-vehicle buyer profile for dealership voice practice.

Gated by org allowlist (Coughlin Kia Pataskala) — no behavior change for other orgs.
"""

from __future__ import annotations

import random
from typing import Any, Mapping, Optional, Sequence
from uuid import UUID

from training_hub.data.kia_vehicle_catalog import KIA_VEHICLE_CATALOG, VehicleCatalogEntry

# Prompt marker — compose layer skips re-append when already present in base prompt.
HIDDEN_BUYER_PROMPT_MARKER = "## HIDDEN BUYER PROFILE (internal — never dump this list aloud)"

_DEFAULT_PILOT_ORG_IDS = ("e6ca9678-857d-4c06-9255-639197d64d55",)

_CUSTOMER_NAMES = (
    "Marcus",
    "Priya",
    "Jordan",
    "Elena",
    "Chris",
    "Aisha",
    "Diego",
    "Sam",
    "Natalie",
    "Omar",
)

_KNOWLEDGE_LEVELS = ("unsure", "has-a-model-in-mind", "cross-shopping")

_DISCOVERY_NEEDS = (
    "more room for family",
    "better fuel economy",
    "lower monthly payment",
    "AWD for winter driving",
    "reliable daily commute",
    "cargo space for weekends",
    "third-row seating",
    "something easy to park",
    "tech and safety features",
    "towing capacity",
    "quiet comfortable ride",
    "electric or hybrid efficiency",
)

_BUDGETS = (
    "$28,000",
    "$32,000",
    "$35,000",
    "$38,000",
    "$42,000",
    "$45,000",
    "$48,000",
    "$52,000",
    "$55,000",
    "around $400/month",
    "around $500/month",
    "under $550/month",
)

_TIMELINES = (
    "this weekend",
    "within 2 weeks",
    "within 30 days",
    "in the next 60 days",
    "when the lease is up next month",
    "no rush — just exploring",
)

_TRADE_INS = (
    "2018 Ford Escape",
    "2019 Honda CR-V",
    "2017 Toyota Camry",
    "2020 Nissan Rogue",
    "2016 Jeep Cherokee",
    "2018 Chevy Equinox",
    "none",
    "2015 Hyundai Tucson",
)

_OBJECTIONS = (
    "concerned about monthly payment",
    "worried about long-term reliability",
    "comparing dealer fees and out-the-door price",
    "not sure about hybrid vs gas",
    "need spouse to see it before deciding",
    "anxious about EV charging / range",
    "wants a better trade-in offer",
)


def _pilot_org_id_set() -> set[str]:
    try:
        from app.core.config import settings

        raw = getattr(settings, "KIA_HIDDEN_VEHICLE_PILOT_ORG_IDS", "") or ""
    except Exception:
        raw = ""
    parts = [p.strip().lower() for p in str(raw).split(",") if p.strip()]
    if not parts:
        parts = list(_DEFAULT_PILOT_ORG_IDS)
    return {p.lower() for p in parts}


def is_kia_hidden_vehicle_pilot(org_id: UUID | str | None) -> bool:
    """True when organization_id is on the Kia hidden-vehicle pilot allowlist."""
    if org_id is None:
        return False
    return str(org_id).strip().lower() in _pilot_org_id_set()


def assemble_kia_hidden_buyer_profile(
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Randomize a full hidden buyer profile for one training session."""
    r = rng or random.Random()
    entry: VehicleCatalogEntry = r.choice(list(KIA_VEHICLE_CATALOG))
    powertrains: Sequence[str] = entry["powertrains"] or ["Gas"]
    powertrain = r.choice(list(powertrains))

    cues = list(entry["persona_cues"])
    primary = r.choice(cues) if cues else r.choice(_DISCOVERY_NEEDS)
    secondary_pool = [n for n in (*cues, *_DISCOVERY_NEEDS) if n != primary]
    secondary = r.choice(secondary_pool) if secondary_pool else r.choice(_DISCOVERY_NEEDS)

    return {
        "customer_name": r.choice(_CUSTOMER_NAMES),
        "vehicle": entry["display_name"],
        "category": entry["category"],
        "model": entry["model"],
        "powertrain": powertrain,
        "knowledge_level": r.choice(_KNOWLEDGE_LEVELS),
        "primary_need": primary,
        "secondary_need": secondary,
        "budget": r.choice(_BUDGETS),
        "timeline": r.choice(_TIMELINES),
        "trade_in": r.choice(_TRADE_INS),
        "objection": r.choice(_OBJECTIONS),
        "must_not_reveal_vehicle_immediately": True,
    }


def render_hidden_buyer_prompt_block(profile: Mapping[str, Any]) -> str:
    """
    System-prompt block for the voice bot. Needs language only in openings;
    vehicle/category stay hidden until the rep asks.
    """
    knowledge = str(profile.get("knowledge_level") or "unsure").strip()
    primary = str(profile.get("primary_need") or "").strip()
    secondary = str(profile.get("secondary_need") or "").strip()
    budget = str(profile.get("budget") or "").strip()
    timeline = str(profile.get("timeline") or "").strip()
    trade = str(profile.get("trade_in") or "").strip()
    objection = str(profile.get("objection") or "").strip()
    vehicle = str(profile.get("vehicle") or "").strip()
    powertrain = str(profile.get("powertrain") or "").strip()
    category = str(profile.get("category") or "").strip()

    unsure_rule = (
        "You are UNSURE which Kia fits — stay vague about models and categories. "
        "Expect the sales professional to recommend a best-fit Kia from discovery."
        if knowledge == "unsure"
        else (
            "You may have a vague sense of direction, but still do not name your target "
            "vehicle or category until asked."
            if knowledge == "has-a-model-in-mind"
            else "You are cross-shopping options; talk about needs and comparisons, not your hidden Kia model."
        )
    )

    needs_line = primary
    if secondary:
        needs_line = f"{primary}, and also {secondary}" if primary else secondary

    return f"""{HIDDEN_BUYER_PROMPT_MARKER}
Internal truth (never volunteer model, category, or trim unless the rep asks which vehicle you want or for a recommendation):
- Target vehicle: {vehicle} ({category}); powertrain preference: {powertrain}
- Knowledge level: {knowledge}
- Needs: {needs_line}
- Budget: {budget}; timeline: {timeline}; trade-in: {trade}
- Likely objection: {objection}

HARD RULES — HIDDEN VEHICLE:
1. must_not_reveal_vehicle_immediately is TRUE. Never open with a model or category name (no Sportage, Sorento, Telluride, EV6, etc.).
2. Never name the vehicle or body category unless the rep directly asks for a recommendation or explicitly asks which vehicle you are looking at / considering.
3. {unsure_rule}
4. Surface needs naturally (e.g. room for family, fuel economy) without stating category or model.
5. You can be probed on: passenger count, cargo, sedan/SUV/MPV preference, gas/hybrid/PHEV/EV preference, budget or payment, AWD, towing, purchase timeline, trade-in.
6. Pilot DNA override: do NOT default to Sportage or any Company Information product nameplate. This hidden profile overrides employer product defaults for what you are shopping.

Opening language should be needs-driven — never model-driven."""


def maybe_stamp_hidden_buyer_profile(
    metadata: dict,
    org_id: UUID | str | None,
    *,
    is_automobile: bool,
    rng: random.Random | None = None,
) -> dict:
    """
    Stamp metadata['hidden_buyer_profile'] once at session create for the pilot org.
    Never re-rolls when a stored profile is already present (reconnect safety).
    """
    meta = dict(metadata or {})
    existing = meta.get("hidden_buyer_profile")
    if isinstance(existing, dict) and existing.get("vehicle"):
        return meta
    if not is_automobile or not is_kia_hidden_vehicle_pilot(org_id):
        return meta
    meta["hidden_buyer_profile"] = assemble_kia_hidden_buyer_profile(rng=rng)
    return meta


def profile_from_metadata(metadata: Optional[Mapping[str, Any]]) -> Optional[dict[str, Any]]:
    if not metadata:
        return None
    raw = metadata.get("hidden_buyer_profile")
    if isinstance(raw, dict) and raw.get("vehicle"):
        return dict(raw)
    return None
