"""Landing post-call analysis stays short and refuses invented rep lines."""

import pytest
from fastapi import HTTPException

from app.features.landing.practice_analysis import (
    assert_gradable,
    normalize_analysis,
    prepare_transcript,
)


def test_prepare_transcript_keeps_the_buyer_greeting_once():
    lines = prepare_transcript(
        "Hi, this is Lina.",
        [
            {"role": "assistant", "content": "Hi, this is Lina."},
            {"role": "user", "content": "I can help with Saturday's order."},
        ],
    )
    assert lines[0] == {"role": "assistant", "content": "Hi, this is Lina."}
    assert len([line for line in lines if line["content"] == "Hi, this is Lina."]) == 1


def test_short_call_is_not_graded():
    with pytest.raises(HTTPException) as exc:
        assert_gradable([{"role": "user", "content": "Hello"}])
    assert exc.value.status_code == 422


def test_normalize_clamps_scores_and_drops_invented_coaching():
    history = [
        {"role": "user", "content": "We can have the arrangement there before noon on Saturday."},
        {"role": "assistant", "content": "Noon is tight. What does that cost?"},
    ]
    result = normalize_analysis(
        {
            "scores": {
                "tonality": 140,
                "pacing": "61.4",
                "objection_handling": None,
                "talk_listen_ratio": -3,
            },
            "strengths": ["  Named a delivery time.  ", "", "Extra line we drop."],
            "improvements": ["Ask what noon being tight actually means."],
            "what_happened": "The rep offered a Saturday delivery. The buyer asked about cost.",
            "coaching": {
                "user_said": "We are the cheapest florist in town.",
                "better_approach": "What does on-time mean for this wedding?",
            },
        },
        history,
    )
    assert result["scores"]["tonality"] == 100
    assert result["scores"]["pacing"] == 61
    assert result["scores"]["objection_handling"] == 0
    assert result["scores"]["talk_listen_ratio"] == 0
    assert result["scores"]["overall"] == 40
    assert result["strengths"] == ["Named a delivery time.", "Extra line we drop."]
    assert result["coaching"] is None


def test_normalize_keeps_a_real_rep_quote():
    history = [
        {"role": "user", "content": "We are the cheapest florist in town, so noon is easy."},
    ]
    result = normalize_analysis(
        {
            "scores": {
                "tonality": 70,
                "pacing": 70,
                "objection_handling": 70,
                "talk_listen_ratio": 70,
                "overall": 80,
            },
            "strengths": ["Sounded sure of the promise."],
            "improvements": ["Ask what the couple cares about besides price."],
            "what_happened": "The rep led with price.",
            "coaching": {
                "user_said": "We are the cheapest florist in town",
                "better_approach": "Noon is doable. What matters most for the couple that morning?",
            },
        },
        history,
    )
    assert result["scores"]["overall"] == 80
    assert result["coaching"]["user_said"] == "We are the cheapest florist in town"
