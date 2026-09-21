"""Unit tests for pre-assessment knowledge-check helpers (quiz-only + Prompt B)."""

from __future__ import annotations

from app.features.hatch_courses.pre_assessment_knowledge_check import (
    PRE_ASSESSMENT_TAUGHT_POINTS_KEY,
    condense_module_taught_points,
    prepare_pre_assessment_quiz_for_module,
    taught_points_grounding_section,
)


def test_condense_module_taught_points_from_text_and_columns():
    blocks = [
        {
            "block_type": "intro",
            "order_index": 0,
            "title": "Welcome",
            "content": {"body": "skip me"},
        },
        {
            "block_type": "read",
            "order_index": 1,
            "title": "Objections",
            "content": {
                "text": "Price pushback usually means value uncertainty.",
                "columns": [{"text": "Ask what success looks like before discounting."}],
            },
        },
        {
            "block_type": "module_assessment",
            "order_index": 2,
            "title": "Cert",
            "content": {},
        },
    ]
    points = condense_module_taught_points(blocks)
    blob = " ".join(points).lower()
    assert "objections" in blob
    assert "price pushback" in blob or "value uncertainty" in blob
    assert "success looks like" in blob
    assert "welcome" not in blob.lower() or "[intro]" not in blob


def test_condense_nested_editor_blocks_payload():
    """Custom/document reads store prose under content.blocks[], not top-level body."""
    blocks = [
        {
            "block_type": "read",
            "order_index": 1,
            "title": "Closing strategies",
            "content": {
                "title": "Effective Closing Strategies for SMBs",
                "blocks": [
                    {
                        "type": "paragraph",
                        "content": "Connect TechCred zero-cost training to SMB pain points.",
                    },
                    {
                        "type": "steps",
                        "steps": [
                            "Identify AI adoption challenges.",
                            "Present TechCred as no-risk.",
                        ],
                    },
                    {
                        "type": "rule",
                        "ruleLabel": "Rule #1",
                        "content": "Address funding and ethics before asking for the close.",
                    },
                    {
                        "type": "example_pair",
                        "good": "Your team can use TechCred for comprehensive AI training at no cost.",
                        "bad": "We offer general AI training that might be useful.",
                    },
                ],
            },
        }
    ]
    points = condense_module_taught_points(blocks)
    blob = " ".join(points).lower()
    assert "techcred" in blob
    assert "no-risk" in blob or "adoption" in blob
    assert "funding and ethics" in blob or "rule #1" in blob
    assert len(points) >= 4


def test_condense_spreads_across_later_blocks():
    """Early example screens must not crowd out later subject-specific lessons."""
    blocks = [
        {
            "block_type": "read_icp_pain",
            "order_index": 1,
            "title": "Pain points",
            "content": {
                "body": "Buyers fear being upsold and confused about financing.",
                "cards": [
                    {"label": "Say this", "text": "We use transparent pricing."},
                    {"label": "Not this", "text": "We have lots of deals."},
                    {"label": "Say this", "text": "Let me break down the numbers."},
                    {"label": "Not this", "text": "Financing is pretty standard."},
                    {"label": "Extra", "text": "Another card that should be capped."},
                    {"label": "Extra2", "text": "Yet another capped card."},
                ],
            },
        },
        {
            "block_type": "read_icp_personality_conscientious",
            "order_index": 2,
            "title": "The Conscientious",
            "content": {
                "traits": ["Detail oriented", "Analytical"],
                "title": "The Conscientious",
            },
        },
    ]
    points = condense_module_taught_points(blocks)
    blob = " ".join(points).lower()
    assert "conscientious" in blob or "detail oriented" in blob
    # Per-block chunk cap should leave room for later personality content.
    assert (
        sum(
            1
            for p in points
            if "transparent pricing" in p.lower() or "lots of deals" in p.lower()
        )
        <= 5
    )


def test_prompt_b_grounding_section():
    text = taught_points_grounding_section(
        ["Handle price by clarifying value"],
        block_type="quiz",
    )
    assert "ONLY TEST THESE TAUGHT POINTS" in text
    assert "Handle price by clarifying value" in text
    assert "MODULE QUIZ" in text


def test_prepare_pre_assessment_quiz_stashes_taught_points():
    prepared = prepare_pre_assessment_quiz_for_module(
        content_types=["intro", "read", "module_assessment", "complete"],
        content_blocks=[
            {
                "block_type": "read",
                "order_index": 1,
                "title": "UVP",
                "content": {"body": "Lead with the buyer outcome, not features."},
            }
        ],
    )
    assert prepared["block_flow"] == [
        "intro",
        "read",
        "knowledge_check",
        "module_assessment",
        "complete",
    ]
    assert prepared["taught_points"]
    assert prepared["taught_points_source"] == "content_blocks"
    assert PRE_ASSESSMENT_TAUGHT_POINTS_KEY in prepared["module_metadata"]


def test_prepare_falls_back_to_lesson_topics_only_when_blocks_empty():
    prepared = prepare_pre_assessment_quiz_for_module(
        content_types=["intro", "read", "module_assessment", "complete"],
        content_blocks=[],
        lesson_topics=["Topic A from outline", "Topic B"],
    )
    assert prepared["taught_points_source"] == "lesson_topics"
    assert prepared["taught_points"] == ["Topic A from outline", "Topic B"]
    # Simulated post-Phase-2 path: real lesson payloads beat outline topics.
    prepared2 = prepare_pre_assessment_quiz_for_module(
        content_types=["intro", "read", "module_assessment", "complete"],
        content_blocks=[
            {
                "block_type": "read",
                "order_index": 1,
                "title": "Real lesson",
                "content": {"body": "Always open with the buyer's TechCred funding gap."},
            }
        ],
        lesson_topics=["Topic A from outline", "Topic B"],
    )
    assert prepared2["taught_points_source"] == "content_blocks"
    blob = " ".join(prepared2["taught_points"]).lower()
    assert "techcred" in blob
    assert "topic a from outline" not in blob
