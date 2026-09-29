"""
Map Training Hub catalog (predefined) scenarios to Company Information focus chips.

DNA focus ids (objections, pricing, product, icp-role, comp-0, …) come from
focus_areas_from_wire() and vary slightly per org. This module resolves semantic
tokens onto the org's actual focus area ids.
"""

from __future__ import annotations

from typing import Iterable, List, Optional, Sequence

from app.features.playground.dna_focus import PlaygroundFocusArea, matching_focus_ids

# Semantic tokens → resolved against org focus_areas in resolve_predefined_focus_ids.
# Use stable ids where possible; "competitors" expands to comp-* areas on the org.
PREDEFINED_DNA_FOCUS_BY_ID: dict[str, list[str]] = {
    # Automobile catalog
    "auto_walk_in_first_time": ["product", "icp-role", "pricing"],
    "auto_phone_internet_lead": ["product", "icp-role"],
    "auto_phone_appointment_come_inside": ["product", "icp-role"],
    "auto_trade_in_dispute": ["objections", "pricing"],
    "auto_ev_considerer": ["product", "objections"],
    "auto_lease_renewal": ["pricing", "product"],
    "auto_fleet_manager": ["icp-role", "product", "method"],
    "auto_payment_monthly_focus": ["pricing", "objections"],
    "auto_tiktok_research_junkie": ["objections", "product", "competitors"],
    "auto_just_looking_browser": ["objections", "product", "pricing"],
    "auto_kia_vs_honda_cross_shop": ["objections", "competitors", "product"],
    "auto_spouse_decision_stall": ["objections", "icp-role"],
    "auto_parent_teen_safety_first": ["product", "icp-role", "pains"],
}

# Hub tags on predefined cards → DNA focus semantic tokens.
_TAG_TO_DNA_TOKENS: dict[str, list[str]] = {
    "objections": ["objections"],
    "objection-handling": ["objections"],
    "price": ["pricing"],
    "pricing": ["pricing"],
    "payment-focus": ["pricing"],
    "monthly-payment": ["pricing"],
    "lease": ["pricing"],
    "cross-shop": ["competitors"],
    "kia-honda": ["competitors"],
    "competitor": ["competitors"],
    "first-time": ["icp-role"],
    "family": ["icp-role"],
    "family-safety": ["icp-role", "pains"],
    "fleet": ["icp-role"],
    "b2b": ["icp-role", "method"],
    "ev": ["product"],
    "trade-in": ["objections", "pricing"],
    "research-savvy": ["objections", "product"],
    "just-looking": ["objections"],
    "spouse-stall": ["objections"],
    "timing": ["objections"],
    "retention": ["pricing", "product"],
    "consultative": ["product", "method"],
    "negotiation": ["objections", "pricing"],
    "commission": ["pricing", "objections"],
    "investor": ["icp-role", "product"],
    "commercial": ["icp-role", "product"],
    "wholesale": ["icp-role", "pricing"],
    "refinance": ["pricing"],
    "refi": ["pricing"],
    "rate-lock": ["pricing"],
    "1031": ["pricing", "method"],
    "cap-rate": ["pricing", "product"],
    "seller": ["icp-role", "objections"],
    "buyer": ["icp-role", "product"],
}

# Substrings in title / description / brief → DNA tokens (lowercase match).
_KEYWORD_TO_DNA_TOKENS: list[tuple[str, list[str]]] = [
    ("objection", ["objections"]),
    ("price", ["pricing"]),
    ("payment", ["pricing"]),
    ("budget", ["pricing"]),
    ("financ", ["pricing"]),
    ("lease", ["pricing"]),
    ("competitor", ["competitors"]),
    ("compare", ["competitors"]),
    ("cross-shop", ["competitors"]),
    ("vs ", ["competitors"]),
    ("commission", ["pricing", "objections"]),
    ("first-time", ["icp-role"]),
    ("investor", ["icp-role"]),
    ("pain point", ["pains"]),
    ("value prop", ["value"]),
    ("methodology", ["method"]),
]


def _expand_token(token: str, areas: Sequence[PlaygroundFocusArea]) -> List[str]:
    t = (token or "").strip().lower()
    if not t:
        return []
    area_ids = [a.id for a in areas]
    if t in area_ids:
        return [t]
    if t == "competitors":
        if "competitors" in area_ids:
            return ["competitors"]
        return [a.id for a in areas if a.id.startswith("comp-")]
    if t == "pains":
        out = [a.id for a in areas if a.id == "pains" or a.id.startswith("pain-")]
        return out or ([a.id for a in areas if a.id == "pains"][:1])
    if t == "product" and not any(a.id == "product" for a in areas):
        # Some orgs only expose company name under product chip
        return [a.id for a in areas if a.id == "product"][:1]
    return []


def _tokens_from_tags(tags: Optional[Iterable[str]]) -> List[str]:
    out: List[str] = []
    for tag in tags or []:
        key = str(tag).strip().lower()
        for token in _TAG_TO_DNA_TOKENS.get(key, []):
            if token not in out:
                out.append(token)
    return out


def _tokens_from_text(*parts: Optional[str]) -> List[str]:
    hay = " ".join(str(p or "") for p in parts).lower()
    out: List[str] = []
    for needle, tokens in _KEYWORD_TO_DNA_TOKENS:
        if needle in hay:
            for token in tokens:
                if token not in out:
                    out.append(token)
    return out


def resolve_predefined_focus_ids(
    scenario_id: str,
    tags: Optional[List[str]],
    title: str,
    description: Optional[str],
    extra: str,
    areas: List[PlaygroundFocusArea],
) -> List[str]:
    """
    Resolve catalog scenario → DNA focus chip ids for this org.
    Returns up to 4 ids, ordered by relevance.
    """
    if not areas:
        return []

    sid = (scenario_id or "").strip()
    semantic: List[str] = []

    for token in PREDEFINED_DNA_FOCUS_BY_ID.get(sid, []):
        if token not in semantic:
            semantic.append(token)

    for token in _tokens_from_tags(tags):
        if token not in semantic:
            semantic.append(token)

    for token in _tokens_from_text(title, description, extra):
        if token not in semantic:
            semantic.append(token)

    resolved: List[str] = []
    seen: set[str] = set()
    for token in semantic:
        for aid in _expand_token(token, areas):
            if aid not in seen:
                seen.add(aid)
                resolved.append(aid)

    if resolved:
        return resolved[:4]

    # Fallback: same heuristic as AI-generated cards.
    return matching_focus_ids(title, description, tags, extra, areas)


def _keep_primary_motion_only(tags: List[str], hub_id: Optional[str]) -> List[str]:
    """One industry motion per card so subcategory filters stay distinct."""
    if not hub_id:
        return list(tags or [])[:20]
    from app.features.playground.hub_subcategories import (
        card_matches_motion,
        force_industry_motion_tag,
        motion_groups_for_hub,
    )

    groups = motion_groups_for_hub(hub_id)
    if not groups:
        return list(tags or [])[:20]
    matched = next((g for g in groups if card_matches_motion(tags or [], g)), None)
    if not matched:
        return list(tags or [])[:20]
    return force_industry_motion_tag(list(tags or []), hub_id, matched)


def attach_focus_ids(
    cards: list, areas: List[PlaygroundFocusArea], hub_id: Optional[str] = None
) -> None:
    """Assign a single primary DNA focus (+ one motion tag) so each filter selection stays distinct."""
    if not cards:
        return
    area_ids = {a.id for a in (areas or [])}
    from app.features.playground.hub_subcategories import all_hub_motion_tags

    motion_tags = {t.lower() for t in all_hub_motion_tags(hub_id)} if hub_id else set()

    for card in cards:
        tags = [str(t).strip() for t in (getattr(card, "tags", None) or []) if str(t).strip()]

        # Capture DNA before motion normalize — force_industry_motion_tag strips any
        # hub motion vocabulary, which can delete a colliding DNA focus id.
        dna_on_card = [t for t in tags if t in area_ids]
        primary_dna = dna_on_card[0] if dna_on_card else None

        tags = _keep_primary_motion_only(tags, hub_id)

        if area_ids:
            kept: list[str] = []
            for t in tags:
                if t in area_ids:
                    continue
                kept.append(t)
            # Re-add motion tags that were also DNA ids (collision case).
            for t in tags:
                if t in area_ids and t.lower() in motion_tags and t != primary_dna:
                    if t not in kept:
                        kept.append(t)
            if primary_dna:
                kept.append(primary_dna)
            tags = kept
        card.tags = tags[:20]

        if not areas:
            card.focus_ids = []
            continue

        extra = " ".join(
            [
                str(getattr(card, "opening_line", None) or ""),
                str(getattr(card, "situation_brief", None) or ""),
            ]
        )
        source = getattr(card, "source", None)

        if primary_dna:
            card.focus_ids = [primary_dna]
            continue

        if source == "predefined":
            resolved = resolve_predefined_focus_ids(
                scenario_id=str(getattr(card, "id", "") or ""),
                tags=tags,
                title=str(getattr(card, "title", "") or ""),
                description=getattr(card, "description", None),
                extra=extra,
                areas=areas,
            )
            card.focus_ids = resolved[:1]
            continue

        matched = matching_focus_ids(
            getattr(card, "title", "") or "",
            getattr(card, "description", None),
            tags,
            extra,
            areas,
        )
        card.focus_ids = matched[:1]
