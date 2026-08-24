"""Industry motion (subcategory) tags for Training Hub two-tier filtering.

Mirrors frontend `trainingHubCatalog.ts` subcategory matchTags so AI-generated
scenarios land under the same industry chips as predefined catalog cards.
"""

from __future__ import annotations

from typing import List, Sequence, Tuple

# Primary motion tags per hub — at least one should appear on each generated card.
HUB_MOTION_TAG_GROUPS: dict[str, list[list[str]]] = {
    "automobile": [
        ["walk-in", "first-time"],
        [
            "payment-focus",
            "research-savvy",
            "just-looking",
            "cross-shop",
            "spouse-stall",
            "family-safety",
        ],
        ["internet-lead", "outbound", "appointment", "phone"],
        # Do not include "objections" — that id is also a DNA focus chip.
        ["trade-in", "appraisal"],
        ["ev", "consultative"],
        ["lease", "retention"],
        ["fleet", "b2b"],
    ],
    "real-estate": [
        ["listing", "buyer", "seller", "lead"],
        ["commercial", "commercial-re", "commercial-leasing", "office-leasing"],
        ["wholesaler", "wholesale", "assignment", "distressed", "off-market"],
        ["investor"],
        ["real-estate-finance"],
    ],
    "saas": [
        ["discovery", "demo", "qualification"],
        # Do not include "pricing" here — it is a DNA focus chip id; including it
        # makes pricing-DNA + renewal-motion cards rematch as procurement motion.
        ["procurement", "contract", "security"],
        ["renewal", "expansion", "upsell"],
    ],
    "insurance": [
        ["claims", "adjuster", "service"],
        ["new-business", "underwriting", "quote"],
        ["renewal", "retention"],
    ],
    "finance": [
        ["lending", "loan", "mortgage", "credit"],
        ["wealth", "investing", "portfolio", "advisory"],
        ["treasury", "commercial-banking", "smb-banking"],
    ],
    "healthcare": [
        ["provider", "hospital", "clinic", "ehr"],
        ["payer", "benefits", "employer"],
        ["pharma", "medical-device", "life-sciences"],
    ],
    "retail": [
        ["store", "field", "merchandising"],
        ["wholesale", "distribution", "b2b-retail"],
        ["ecommerce", "marketplace", "dtc"],
    ],
    "recruiting": [
        ["candidate", "sourcing", "outreach"],
        ["hiring-manager", "client", "req"],
        ["retainer", "contract", "fee"],
    ],
}

# Soft floor for LLM generation; select_coverage_pairs expands to full DNA×motion cartesian.
MAX_COVERAGE_SCENARIOS = 36

# Training Hub two-tier filters: at least this many distinct cards per DNA × motion combo.
COVERAGE_SCENARIOS_PER_PAIR = 3

# Keep LLM batches small enough that models reliably return the full JSON array.
MAX_PERSONAS_PER_LLM_BATCH = 9


def expand_coverage_slots(
    pairs: Sequence[Tuple[str, list[str]]],
    per_pair: int = COVERAGE_SCENARIOS_PER_PAIR,
) -> List[Tuple[str, list[str]]]:
    """Repeat each DNA×motion pair so generation yields multiple cards per filter combo."""
    n = max(1, int(per_pair))
    out: List[Tuple[str, list[str]]] = []
    for aid, group in pairs:
        for _ in range(n):
            out.append((aid, list(group)))
    return out


def chunk_motion_groups(
    motion_groups: Sequence[Sequence[str]],
    max_batch: int = MAX_PERSONAS_PER_LLM_BATCH,
) -> List[List[list[str]]]:
    """Split a DNA area's motion slots into LLM-sized batches."""
    size = max(1, int(max_batch))
    groups = [list(g) for g in motion_groups]
    if not groups:
        return []
    return [groups[i : i + size] for i in range(0, len(groups), size)]


def motion_groups_for_hub(hub_id: str) -> list[list[str]]:
    return list(HUB_MOTION_TAG_GROUPS.get((hub_id or "").strip().lower()) or [])


def motion_tag_prompt_line(hub_id: str) -> str:
    """Human-readable tag guidance for LLM prompts."""
    groups = motion_groups_for_hub(hub_id)
    if not groups:
        return ""
    parts: List[str] = []
    for g in groups:
        parts.append("/".join(g[:3]))
    return (
        "Also include exactly one industry-motion tag group (pick one primary tag from a group): "
        + "; ".join(parts)
        + "."
    )


def has_any_motion_tag(tags: Sequence[str], hub_id: str) -> bool:
    groups = motion_groups_for_hub(hub_id)
    lower = {str(t).strip().lower() for t in tags if str(t).strip()}
    for group in groups:
        if any(t in lower for t in group):
            return True
    return False


def card_matches_motion(tags: Sequence[str], group: Sequence[str]) -> bool:
    lower = {str(t).strip().lower() for t in tags if str(t).strip()}
    return any(t in lower for t in group)


def all_hub_motion_tags(hub_id: str) -> set[str]:
    out: set[str] = set()
    for group in motion_groups_for_hub(hub_id):
        out.update(group)
    return out


def stamp_industry_motion_tag(tags: List[str], hub_id: str, index: int = 0) -> List[str]:
    """
    Ensure at least one industry-motion tag is present.
    Distributes across motion groups by index when missing.
    """
    groups = motion_groups_for_hub(hub_id)
    out = [str(t).strip() for t in tags if str(t).strip()]
    if not groups or has_any_motion_tag(out, hub_id):
        return out[:20]
    group = groups[index % len(groups)]
    return force_industry_motion_tag(out, hub_id, group)


def force_industry_motion_tag(
    tags: List[str], hub_id: str, motion_group: Sequence[str]
) -> List[str]:
    """Replace other hub motion tags with this group's primary tag."""
    if not motion_group:
        return [str(t).strip() for t in tags if str(t).strip()][:20]
    strip = all_hub_motion_tags(hub_id)
    primary = str(motion_group[0]).strip()
    out = [str(t).strip() for t in tags if str(t).strip() and str(t).strip().lower() not in strip]
    if primary and primary.lower() not in {t.lower() for t in out}:
        out.append(primary)
    return out[:20]


def select_coverage_pairs(
    area_ids: Sequence[str], hub_id: str, max_n: int | None = None
) -> List[Tuple[str, list[str]]]:
    """
    Full DNA focus id × motion-group cartesian (capped).

    Default cap is max(MAX_COVERAGE_SCENARIOS, |DNA| × |motions|) so every
    Training Hub filter combo can get its own card.
    """
    aids = [str(a).strip() for a in area_ids if str(a).strip()]
    groups = motion_groups_for_hub(hub_id)
    if not aids:
        aids = ["product"]
    if not groups:
        cap = max_n if max_n is not None else MAX_COVERAGE_SCENARIOS
        return [(a, []) for a in aids[:cap]]

    full = len(aids) * len(groups)
    cap = max_n if max_n is not None else max(MAX_COVERAGE_SCENARIOS, full)

    pairs: List[Tuple[str, list[str]]] = []
    seen: set[Tuple[str, str]] = set()

    def add(aid: str, group: list[str]) -> None:
        key = (aid, group[0] if group else "")
        if key in seen or len(pairs) >= cap:
            return
        seen.add(key)
        pairs.append((aid, list(group)))

    # Pass 1: every DNA with rotating motions
    for i, aid in enumerate(aids):
        add(aid, groups[i % len(groups)])
    # Pass 2: every motion with rotating DNA
    for i, group in enumerate(groups):
        add(aids[i % len(aids)], group)
    # Pass 3: fill cartesian
    for aid in aids:
        for group in groups:
            if len(pairs) >= cap:
                return pairs
            add(aid, group)
    return pairs
