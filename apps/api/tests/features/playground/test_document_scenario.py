"""Tests for playground document scenario extraction."""

from app.features.playground.document_scenario import select_document_excerpt


def test_select_document_excerpt_short_text_unchanged():
    text = "Buyer wants lower payment. Manager involved."
    excerpt, summary = select_document_excerpt(text, "payment objection")
    assert excerpt == text
    assert "Buyer" in summary


def test_select_document_excerpt_long_text_clips():
    filler = "unrelated content " * 500
    focus = "trade-in appraisal objection customer angry"
    text = filler + focus + filler
    excerpt, _ = select_document_excerpt(text, "trade-in objection")
    assert len(excerpt) <= 14_000
    assert "trade-in" in excerpt.lower() or "objection" in excerpt.lower()
