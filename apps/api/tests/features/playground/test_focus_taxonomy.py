"""Industry motion tags + Training Hub two-tier focus helpers."""

from __future__ import annotations

from types import SimpleNamespace

from app.features.playground.dna_focus import PlaygroundFocusArea
from app.features.playground.hub_subcategories import (
    COVERAGE_SCENARIOS_PER_PAIR,
    HUB_MOTION_TAG_GROUPS,
    chunk_motion_groups,
    expand_coverage_slots,
    force_industry_motion_tag,
    has_any_motion_tag,
    motion_tag_prompt_line,
    select_coverage_pairs,
    stamp_industry_motion_tag,
)
from app.features.playground.predefined_dna_focus import attach_focus_ids


def test_all_hubs_have_motion_groups():
    expected = {
        "automobile",
        "real-estate",
        "saas",
        "insurance",
        "finance",
        "healthcare",
        "retail",
        "recruiting",
    }
    assert expected <= set(HUB_MOTION_TAG_GROUPS.keys())
    for hub, groups in HUB_MOTION_TAG_GROUPS.items():
        assert groups, hub
        assert all(len(g) >= 1 for g in groups), hub


def test_stamp_adds_motion_when_missing():
    tags = stamp_industry_motion_tag(["saas", "b2b"], "saas", index=0)
    assert has_any_motion_tag(tags, "saas")
    assert "discovery" in [t.lower() for t in tags]


def test_stamp_distributes_by_index():
    a = stamp_industry_motion_tag(["insurance"], "insurance", index=0)
    b = stamp_industry_motion_tag(["insurance"], "insurance", index=1)
    assert "claims" in [t.lower() for t in a]
    assert "new-business" in [t.lower() for t in b]


def test_stamp_idempotent_when_motion_present():
    tags = stamp_industry_motion_tag(["saas", "renewal", "expansion"], "saas", index=0)
    assert tags.count("discovery") == 0
    assert "renewal" in tags


def test_force_replaces_other_motions():
    tags = force_industry_motion_tag(
        ["saas", "discovery", "demo"], "saas", ["renewal", "expansion"]
    )
    assert "renewal" in tags
    assert "discovery" not in tags


def test_motion_prompt_line_for_other_industries():
    line = motion_tag_prompt_line("finance")
    assert "lending" in line
    assert "wealth" in line
    assert motion_tag_prompt_line("unknown-hub") == ""


def test_select_coverage_pairs_covers_dna_and_motions():
    areas = ["objections", "pricing", "product"]
    pairs = select_coverage_pairs(areas, "saas")
    dna_ids = {a for a, _ in pairs}
    motion_primaries = {m[0] for _, m in pairs if m}
    assert dna_ids >= set(areas)
    assert motion_primaries >= {"discovery", "procurement", "renewal"}
    assert len(pairs) == 3 * 3


def test_select_coverage_pairs_automobile_full_cartesian():
    areas = [
        "icp-role",
        "pains",
        "objections",
        "competitors",
        "pricing",
        "product",
        "value",
        "method",
    ]
    pairs = select_coverage_pairs(areas, "automobile")
    assert len(pairs) == 8 * 7
    assert {a for a, _ in pairs} == set(areas)
    primaries = {m[0] for _, m in pairs if m}
    assert "trade-in" in primaries
    assert "objections" not in primaries  # DNA collision removed from motion group


def test_automobile_trade_motion_does_not_use_objections_tag():
    trade = next(g for g in HUB_MOTION_TAG_GROUPS["automobile"] if g[0] == "trade-in")
    assert "objections" not in trade


def test_expand_coverage_slots_triples_each_pair():
    pairs = select_coverage_pairs(["pricing", "product"], "saas")
    assert len(pairs) == 2 * 3
    slots = expand_coverage_slots(pairs)
    assert COVERAGE_SCENARIOS_PER_PAIR == 3
    assert len(slots) == len(pairs) * COVERAGE_SCENARIOS_PER_PAIR
    # Each unique DNA×motion primary appears exactly 3 times
    from collections import Counter

    counts = Counter((aid, g[0] if g else "") for aid, g in slots)
    assert all(n == 3 for n in counts.values())


def test_chunk_motion_groups_respects_batch_size():
    groups = [["a"], ["b"], ["c"], ["d"], ["e"], ["f"], ["g"], ["h"], ["i"], ["j"]]
    chunks = chunk_motion_groups(groups, max_batch=9)
    assert len(chunks) == 2
    assert len(chunks[0]) == 9
    assert len(chunks[1]) == 1


def test_attach_focus_ids_keeps_one_dna_and_one_motion():
    areas = [
        PlaygroundFocusArea(id="objections", label="Objections", needles=["price"]),
        PlaygroundFocusArea(id="pricing", label="Pricing", needles=["budget"]),
    ]
    cards = [
        SimpleNamespace(
            id="1",
            source="ai",
            focus_ids=[],
            tags=["saas", "discovery", "renewal", "objections", "pricing"],
            title="A",
            description="",
            opening_line=None,
            situation_brief=None,
        ),
        SimpleNamespace(
            id="2",
            source="ai",
            focus_ids=[],
            tags=["saas", "procurement", "objections"],
            title="Budget freeze",
            description="Stuck on discount",
            opening_line=None,
            situation_brief=None,
        ),
    ]
    attach_focus_ids(cards, areas, hub_id="saas")
    for card in cards:
        assert len(card.focus_ids) <= 1
        motion_hits = sum(
            1 for g in HUB_MOTION_TAG_GROUPS["saas"] if any(t in (card.tags or []) for t in g)
        )
        assert motion_hits <= 1
    # First card keeps stamped DNA (objections before pricing in tags after normalize)
    assert cards[0].focus_ids == ["objections"]


def test_attach_focus_ids_preserves_dna_objections_with_trade_in_motion():
    areas = [
        PlaygroundFocusArea(id="objections", label="Objections", needles=["pushback"]),
        PlaygroundFocusArea(id="pricing", label="Pricing", needles=["budget"]),
    ]
    cards = [
        SimpleNamespace(
            id="1",
            source="ai",
            focus_ids=[],
            tags=["automobile", "objections", "trade-in"],
            title="Trade-in DNA objections",
            description="",
            opening_line=None,
            situation_brief=None,
        ),
    ]
    attach_focus_ids(cards, areas, hub_id="automobile")
    assert cards[0].focus_ids == ["objections"]
    tags = [t.lower() for t in (cards[0].tags or [])]
    assert "objections" in tags
    assert "trade-in" in tags


def test_attach_focus_ids_preserves_dna_pricing_alongside_procurement_motion():
    """DNA chip 'pricing' must not be wiped when motion uses procurement vocabulary."""
    areas = [
        PlaygroundFocusArea(id="pricing", label="Pricing", needles=["budget"]),
        PlaygroundFocusArea(id="icp-role", label="Buyer ICP", needles=["buyer"]),
    ]
    cards = [
        SimpleNamespace(
            id="1",
            source="ai",
            focus_ids=[],
            tags=["saas", "pricing", "procurement"],
            title="Pricing DNA + procurement motion",
            description="",
            opening_line=None,
            situation_brief=None,
        ),
        SimpleNamespace(
            id="2",
            source="ai",
            focus_ids=[],
            tags=["saas", "pricing", "renewal"],
            title="Pricing DNA + renewal motion",
            description="",
            opening_line=None,
            situation_brief=None,
        ),
    ]
    attach_focus_ids(cards, areas, hub_id="saas")
    assert cards[0].focus_ids == ["pricing"]
    assert "procurement" in [t.lower() for t in (cards[0].tags or [])]
    assert cards[1].focus_ids == ["pricing"]
    assert "renewal" in [t.lower() for t in (cards[1].tags or [])]
    assert "procurement" not in [t.lower() for t in (cards[1].tags or [])]
