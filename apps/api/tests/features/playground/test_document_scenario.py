"""Tests for playground document scenario extraction."""

from unittest.mock import AsyncMock, patch

import pytest

from app.features.playground.document_scenario import (
    generate_scenario_draft_from_sources,
    select_document_excerpt,
)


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


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_generate_scenario_draft_uses_shared_llm_without_reasoning_effort(mock_llm):
    mock_llm.return_value = {
        "title": "Trade-in negotiation",
        "description": "Buyer pushes back on appraisal.",
        "persona_name": "Jordan Lee",
        "persona_disc_type": "D",
        "difficulty": "medium",
        "opening_line": "Your number is lower than I expected.",
        "situation_brief": "Buyer comparing trade offers.",
        "objection_patterns": ["Need more for my trade"],
        "background": "Repeat customer.",
        "tone": "Firm",
        "gender": "male",
        "industry": "Automotive",
        "document_summary": "Trade appraisal notes.",
        "practice_prompt": "Practice as the sales rep.",
        "system_prompt": "You are the buyer only.",
    }

    draft = await generate_scenario_draft_from_sources(
        company_context="Kia dealership",
        user_prompt="trade-in objection",
        document_text="Buyer upset about trade-in appraisal value.",
        hub_id="automobile",
    )

    assert draft["title"] == "Trade-in negotiation"
    assert draft["source"] == "document"
    mock_llm.assert_awaited_once()
    assert "reasoning_effort" not in (mock_llm.await_args.kwargs or {})
