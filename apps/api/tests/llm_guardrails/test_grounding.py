"""Factual blocks need source ids before publish."""

from app.llm_guardrails.grounding import grounding_error


def test_factual_block_without_source_ids_cannot_publish():
    message = grounding_error(
        {
            "title": "Pricing",
            "provenance": "verified",
            "source_ids": [],
            "content": {"factual": True},
        }
    )
    assert message
    assert "source_ids" in message


def test_verified_block_with_source_ids_can_publish():
    assert (
        grounding_error(
            {
                "title": "Pricing",
                "provenance": "verified",
                "source_ids": ["products.pricing_model"],
            }
        )
        is None
    )


def test_admin_asserted_block_cannot_publish():
    message = grounding_error(
        {
            "title": "Discount",
            "provenance": "admin_asserted",
            "source_ids": ["products.pricing_model"],
        }
    )
    assert message
    assert "admin_asserted" in message


def test_legacy_block_without_provenance_is_not_gated():
    assert grounding_error({"title": "Old lesson", "content": {"markdown": "Hello"}}) is None
