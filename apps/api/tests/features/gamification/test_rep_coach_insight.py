"""Admin leaderboard coaching: the "needs work" list comes from the rep's own session feedback."""

from __future__ import annotations

from app.features.gamification.leaderboard_ai import (
    _fallback_coach_rep_insight,
    recurring_session_notes,
)

SESSIONS = [
    {
        "strengths_sample": ["Strong rapport"],
        "improvements_sample": ["Rushed the close", "Skipped discovery"],
    },
    {"strengths_sample": ["strong  rapport"], "improvements_sample": ["Skipped discovery"]},
    {"strengths_sample": [], "improvements_sample": ["skipped discovery", ""]},
]


def test_recurring_notes_rank_by_repeats_and_keep_first_wording():
    assert recurring_session_notes(SESSIONS, "improvements_sample") == [
        "Skipped discovery",
        "Rushed the close",
    ]
    assert recurring_session_notes(SESSIONS, "strengths_sample") == ["Strong rapport"]
    assert recurring_session_notes([], "improvements_sample") == []


def test_fallback_uses_real_session_feedback_and_never_invents_gaps():
    insight = _fallback_coach_rep_insight({"target_name": "Mia", "recent_sessions": SESSIONS})
    assert insight["doing_well"] == ["Strong rapport"]
    assert insight["needs_work"] == ["Skipped discovery", "Rushed the close"]
    assert insight["coaching_actions"] == [] and insight["analysis"] == ""
    empty = _fallback_coach_rep_insight({"target_name": "Mia", "recent_sessions": []})
    assert empty["doing_well"] == [] and empty["needs_work"] == [] and empty["headline"] == ""
