"""Predefined catalog scenarios map to Company Information focus chips."""

from app.features.playground.dna_focus import PlaygroundFocusArea
from app.features.playground.predefined_dna_focus import (
    PREDEFINED_DNA_FOCUS_BY_ID,
    resolve_predefined_focus_ids,
)


def _areas(*specs: tuple[str, str]) -> list[PlaygroundFocusArea]:
    return [
        PlaygroundFocusArea(id=fid, label=label, needles=[label.lower()]) for fid, label in specs
    ]


def test_automobile_trade_in_maps_to_objections_and_pricing():
    areas = _areas(
        ("objections", "Objections"),
        ("pricing", "Pricing"),
        ("product", "Product"),
    )
    ids = resolve_predefined_focus_ids(
        "auto_trade_in_dispute",
        tags=["automobile", "trade-in", "objections"],
        title="Trade-In Value Dispute",
        description="Customer unhappy with ACV",
        extra="",
        areas=areas,
    )
    assert "objections" in ids
    assert "pricing" in ids


def test_cross_shop_expands_competitors_area():
    areas = _areas(
        ("objections", "Objections"),
        ("competitors", "Competitors"),
        ("product", "Product"),
    )
    ids = resolve_predefined_focus_ids(
        "auto_kia_vs_honda_cross_shop",
        tags=["automobile", "cross-shop", "objections"],
        title="Kia vs Honda Cross-Shop",
        description="",
        extra="",
        areas=areas,
    )
    assert "objections" in ids
    assert "competitors" in ids


def test_real_estate_catalog_infers_from_tags():
    areas = _areas(
        ("objections", "Objections"),
        ("icp-role", "Buyer ICP"),
        ("product", "Product"),
    )
    ids = resolve_predefined_focus_ids(
        "excited-first-time-buyer",
        tags=["residential", "buyer", "first-time", "objection-handling"],
        title="The Excited First-Time Buyer",
        description="Pre-approved first timer",
        extra="What if prices drop?",
        areas=areas,
    )
    assert "objections" in ids
    assert "icp-role" in ids


def test_all_automobile_catalog_ids_have_explicit_mapping():
    from training_hub.data.automobile_scenarios import AUTOMOBILE_SCENARIOS

    missing = [s.id for s in AUTOMOBILE_SCENARIOS if s.id not in PREDEFINED_DNA_FOCUS_BY_ID]
    assert missing == [], f"Add DNA focus mapping for: {missing}"
