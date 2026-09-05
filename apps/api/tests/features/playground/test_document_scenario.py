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
    system_msg, user_msg = mock_llm.await_args.args[:2]
    assert "PRIMARY" in system_msg or "PRIMARY" in user_msg
    assert "trade-in objection" in user_msg


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_text_only_draft_prioritizes_user_description(mock_llm):
    mock_llm.return_value = {
        "title": "CFO stall",
        "description": "Skeptical CFO delaying signature.",
        "persona_name": "Morgan Blake",
        "persona_disc_type": "C",
        "difficulty": "hard",
        "opening_line": "I'm not signing anything this week.",
        "situation_brief": "CFO wants more ROI proof.",
        "objection_patterns": ["Need board approval"],
        "background": "CFO at a logistics company.",
        "tone": "Skeptical",
        "gender": "female",
        "industry": "Logistics",
        "document_summary": None,
        "practice_prompt": "You are a skeptical CFO stalling on signature.",
        "system_prompt": "You are the CFO buyer only.",
    }

    draft = await generate_scenario_draft_from_sources(
        company_context="Acme SaaS",
        user_prompt="skeptical CFO at a logistics company, stalling on signature",
        document_text=None,
        hub_id="saas",
    )

    assert draft["source"] == "text"
    system_msg, user_msg = mock_llm.await_args.args[:2]
    assert "free-text description" in system_msg or "ONLY source of truth" in system_msg
    assert "Document excerpts" not in user_msg
    assert "stalling on signature" in user_msg
    assert user_msg.index("User's scenario description") < user_msg.index("Company / offer context")


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_text_only_fallback_keeps_user_prompt(mock_llm):
    mock_llm.side_effect = RuntimeError("llm down")
    draft = await generate_scenario_draft_from_sources(
        company_context="Acme",
        user_prompt="angry fleet manager comparing lease rates",
        document_text=None,
        hub_id="automobile",
    )
    assert "angry fleet manager" in draft["title"] or "angry fleet manager" in draft["description"]
    assert "angry fleet manager" in draft["practice_prompt"]
    assert draft["source"] == "text"