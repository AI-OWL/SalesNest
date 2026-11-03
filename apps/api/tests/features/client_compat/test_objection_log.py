from datetime import datetime, timezone
from uuid import uuid4

from app.features.client_compat.routes import build_objection_log, _buyer_objection_outcome


def _row(feedback, *, overall=80, metadata=None, when=None):
    return (
        feedback,
        overall,
        uuid4(),
        when or datetime(2026, 11, 2, 15, 0, tzinfo=timezone.utc),
        metadata or {"scenario_title": "Budget call"},
    )


def test_ignores_improvements_and_coaching():
    payload = build_objection_log(
        [
            _row(
                {
                    "improvements": ["Start with a clear intro and ask permission to speak."],
                    "next_steps": ["Stop arguing with the prospect"],
                    "metrics": {
                        "user_turn_coaching": [
                            {
                                "user_said": "Hello",
                                "what_was_wrong": "Start with a clear intro",
                                "better_approach": "Ask permission",
                            }
                        ]
                    },
                    "objections": {"total_raised": 0, "details": []},
                }
            )
        ]
    )
    assert payload["log"] == []
    assert payload["objections"] == []


def test_maps_buyer_details_and_groups_repeats():
    payload = build_objection_log(
        [
            _row(
                {
                    "objections": {
                        "details": [
                            {
                                "objection": "I don't have the budget",
                                "overcome": True,
                                "rep_response": "Here is the ROI",
                                "start_seconds": 42,
                            }
                        ]
                    },
                    "metrics": {"audio": {"estimated_wpm": 140}},
                }
            ),
            _row(
                {
                    "objections": {
                        "details": [
                            {
                                "objection": "i don't have the budget",
                                "overcome": False,
                                "rep_response": "Oh",
                                "better_response": "Ask what they budgeted",
                            }
                        ]
                    }
                }
            ),
        ]
    )
    assert len(payload["log"]) == 1
    row = payload["log"][0]
    assert row["text"].lower().startswith("i don't have the budget")
    assert row["count"] == 2
    assert row["status"] == "handled"
    assert row["has_audio"] is True
    assert row["start_seconds"] == 42
    assert payload["handled"] == 1
    assert payload["raised"] == 1


def test_unknown_outcome_is_unscored_not_missed():
    assert _buyer_objection_outcome("budget is tight") == "unscored"
    assert _buyer_objection_outcome({"objection": "later"}) == "unscored"
    assert _buyer_objection_outcome({"objection": "later", "overcome": False}) == "missed"
    payload = build_objection_log(
        [_row({"objections": {"details": [{"objection": "Call me next quarter"}]}})]
    )
    assert payload["log"][0]["status"] == "unscored"
