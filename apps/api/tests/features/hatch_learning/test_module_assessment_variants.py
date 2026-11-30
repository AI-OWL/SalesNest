"""Module assessment retry variants: attempt selection, fallback, unchanged rubric fields."""

from __future__ import annotations

from hatch.module_assessment.certification import build_certification_voice_instructions
from hatch.module_assessment.variants import (
    MODULE_STANDARD_DIFFICULTY,
    apply_variant_to_assessment_payload,
    build_deterministic_variants,
    buyer_context_appendix,
    select_variant,
    variant_index_for_attempt_number,
)


def _base_payload() -> dict:
    return {
        "moduleTitle": "Price Objections",
        "scenarioTitle": "Defend value on a $24k deal",
        "prospectName": "Dana Shaw",
        "prospectRole": "Homeowner",
        "scenarioBrief": "You are calling Dana about a solar quote; she thinks the price is too high.",
        "objectives": [
            "Acknowledge cost concern",
            "Tie payment to bill savings",
            "Confirm next step",
        ],
        "passingScore": 65,
        "certificationQuestions": ["Why is this worth it?", "What if I wait?"],
    }


def test_variant_index_cycles_by_attempt():
    assert variant_index_for_attempt_number(1, 3) == 0
    assert variant_index_for_attempt_number(2, 3) == 1
    assert variant_index_for_attempt_number(3, 3) == 2
    assert variant_index_for_attempt_number(4, 3) == 0
    assert variant_index_for_attempt_number(1, 0) == 0


def test_select_variant_no_variants_legacy():
    payload = _base_payload()
    variant, idx = select_variant(payload, attempt_number=2)
    assert variant is None
    assert idx == 0


def test_select_variant_second_attempt_picks_index_one():
    payload = {
        **_base_payload(),
        "assessment_variants": [
            {
                "buyerPersonality": "Skeptical",
                "primaryObjection": "Too expensive",
                "difficulty": "standard",
                "brief": "First buyer",
                "prospectName": "A",
            },
            {
                "buyerPersonality": "Analytical",
                "primaryObjection": "Need ROI proof",
                "difficulty": "standard",
                "brief": "Second buyer",
                "prospectName": "B",
            },
            {
                "buyerPersonality": "Warm",
                "primaryObjection": "Bad past vendor",
                "difficulty": "standard",
                "brief": "Third buyer",
                "prospectName": "C",
            },
        ],
    }
    v1, i1 = select_variant(payload, attempt_number=1)
    v2, i2 = select_variant(payload, attempt_number=2)
    assert i1 == 0 and v1["prospectName"] == "A"
    assert i2 == 1 and v2["prospectName"] == "B"


def test_deterministic_variants_share_module_standard_difficulty():
    base = _base_payload()
    variants = build_deterministic_variants(base, "Price Objections")
    assert len(variants) == 3
    assert {v["difficulty"] for v in variants} == {MODULE_STANDARD_DIFFICULTY}
    names = {v["prospectName"] for v in variants}
    objections = {v["primaryObjection"] for v in variants}
    assert len(names) >= 2
    assert len(objections) >= 2


def test_apply_variant_preserves_rubric_fields():
    base = _base_payload()
    variant, _ = select_variant(
        {
            **base,
            "assessment_variants": build_deterministic_variants(base, "Price Objections"),
        },
        attempt_number=2,
    )
    effective = apply_variant_to_assessment_payload(base, variant)
    assert effective["objectives"] == base["objectives"]
    assert effective["passingScore"] == base["passingScore"]
    assert effective["certificationQuestions"] == base["certificationQuestions"]
    assert (
        effective["prospectName"] != base["prospectName"]
        or effective["scenarioBrief"] != base["scenarioBrief"]
    )


def test_apply_variant_unchanged_without_variants():
    base = _base_payload()
    assert apply_variant_to_assessment_payload(base, None) == base


def test_certification_instructions_same_with_or_without_variant_overlay():
    base = _base_payload()
    digest = "Lesson: price anchoring and payment options."
    cert_a = build_certification_voice_instructions(base, digest)
    variant = {
        "buyerPersonality": "Direct",
        "primaryObjection": "Show me ROI",
        "difficulty": "standard",
        "brief": "Different buyer",
    }
    effective = apply_variant_to_assessment_payload(base, variant)
    cert_b = build_certification_voice_instructions(effective, digest)
    assert cert_a == cert_b


def test_buyer_appendix_includes_objection_not_difficulty_bands():
    text = buyer_context_appendix(
        {
            "buyerPersonality": "Skeptical CFO",
            "primaryObjection": "Budget frozen",
            "difficulty": "advanced",
        }
    )
    assert "Budget frozen" in text
    assert "Difficulty band" not in text
    assert "same certification intensity" in text
