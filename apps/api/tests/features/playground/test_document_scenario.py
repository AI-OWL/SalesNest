"""Tests for playground document scenario extraction."""

from unittest.mock import AsyncMock, patch

import pytest

from app.features.playground.document_scenario import (
    generate_scenario_draft_from_sources,
    generate_scenario_drafts_from_sources,
    looks_like_scenario_list,
    select_document_excerpt,
    split_scenario_sections,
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


def test_looks_like_scenario_list_detects_numbered_blocks():
    text = """
Scenario 1: Price objection on lease
Buyer is comparing payments.

Scenario 2: Trade-in appraisal fight
Customer angry about valuation.

Scenario 3: Service appointment no-show
"""
    assert looks_like_scenario_list(text)
    assert len(split_scenario_sections(text)) >= 3


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_generate_scenario_draft_uses_shared_llm_without_reasoning_effort(mock_llm):
    mock_llm.return_value = {
        "scenarios": [
            {
                "title": "Trade-in negotiation",
                "description": "Buyer pushes back on appraisal.",
                "persona_name": "Derek Halstead",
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
        ]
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
    assert "MULTIPLE" in system_msg or "scenarios" in system_msg.lower()
    assert "trade-in" in user_msg.lower() or "trade-in objection" in user_msg


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_document_list_returns_multiple_drafts(mock_llm):
    mock_llm.return_value = {
        "scenarios": [
            {
                "title": "Lease payment shopper",
                "description": "Comparing monthly payments.",
                "persona_name": "Elena Vasquez",
                "persona_disc_type": "C",
                "difficulty": "medium",
                "opening_line": "What is the real payment?",
                "situation_brief": "Shopper comparing three dealers.",
                "objection_patterns": ["Too high"],
                "background": "First SUV.",
                "tone": "Cautious",
                "gender": "female",
                "industry": "Automotive",
                "document_summary": "Scenario 1",
                "practice_prompt": "Lease payment practice.",
                "system_prompt": "You are the shopper.",
            },
            {
                "title": "Trade-in fight",
                "description": "Angry about appraisal.",
                "persona_name": "Marcus Webb",
                "persona_disc_type": "D",
                "difficulty": "hard",
                "opening_line": "CarMax offered more.",
                "situation_brief": "Trade appraisal conflict.",
                "objection_patterns": ["Match CarMax"],
                "background": "Repeat buyer.",
                "tone": "Frustrated",
                "gender": "male",
                "industry": "Automotive",
                "document_summary": "Scenario 2",
                "practice_prompt": "Trade-in practice.",
                "system_prompt": "You are the shopper.",
            },
        ]
    }

    doc = """
Scenario 1: Lease payment shopper
Comparing monthly payments across dealers.

Scenario 2: Trade-in appraisal fight
Customer angry about valuation vs CarMax.
"""
    drafts = await generate_scenario_drafts_from_sources(
        company_context="Kia dealership",
        user_prompt="",
        document_text=doc,
        hub_id="automobile",
    )

    assert len(drafts) == 2
    assert drafts[0]["title"] == "Lease payment shopper"
    assert drafts[1]["title"] == "Trade-in fight"
    assert all(d["source"] == "document" for d in drafts)
    system_msg, _ = mock_llm.await_args.args[:2]
    assert "MULTIPLE" in system_msg


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_list_doc_section_fallback_when_llm_collapses(mock_llm):
    mock_llm.return_value = {
        "title": "Blended practice",
        "description": "One generic scenario.",
        "persona_name": "Samira Okonkwo",
        "persona_disc_type": "I",
        "difficulty": "medium",
        "opening_line": "Hi",
        "situation_brief": "Generic.",
        "objection_patterns": ["Maybe later"],
        "background": "Buyer.",
        "tone": "Calm",
        "gender": "female",
        "industry": "Automotive",
        "document_summary": "Whole doc",
        "practice_prompt": "Blended practice prompt with enough detail.",
        "system_prompt": "You are the buyer.",
    }

    doc = """
Scenario 1: Payment shopper
Lots of detail about payments and fees for the first practice situation.

Scenario 2: Trade-in fight
Lots of detail about appraisal tension and competing offers.

Scenario 3: Service follow-up
Lots of detail about a missed appointment and warranty concerns.
"""
    drafts = await generate_scenario_drafts_from_sources(
        company_context="Dealer",
        user_prompt="",
        document_text=doc,
        hub_id="automobile",
    )
    assert len(drafts) >= 3


@pytest.mark.asyncio
@patch("app.features.playground.document_scenario.openai_chat_json", new_callable=AsyncMock)
async def test_text_only_draft_prioritizes_user_description(mock_llm):
    mock_llm.return_value = {
        "title": "CFO stall",
        "description": "Skeptical CFO delaying signature.",
        "persona_name": "Priya Natarajan",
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
