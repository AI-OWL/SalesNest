"""Field versions move only when the value changes."""

from app.features.onboarding_rag.field_version import block_references_field, next_field_version


def test_identical_value_does_not_bump():
    assert next_field_version(3, "10% off", "10%  off") == 3


def test_changed_value_bumps():
    assert next_field_version(3, "10% off", "15% off") == 4


def test_block_reference_matches_field_key_or_version_map():
    assert block_references_field(["products.pricing_model"], {}, "products.pricing_model")
    assert block_references_field([], {"products.pricing_model": 2}, "products.pricing_model")
    assert not block_references_field(
        ["objections.price"], {"objections.price": 1}, "products.pricing_model"
    )
