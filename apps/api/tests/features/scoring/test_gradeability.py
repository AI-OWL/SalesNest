"""P0 acceptance: incomplete short calls never get overall scores or invented feedback."""

from __future__ import annotations

from app.features.scoring.gradeability import assess_gradeability
from app.voice.livekit.transcript import user_turn_is_meaningful


def test_greeting_alone_is_not_meaningful():
    assert user_turn_is_meaningful("Hello there") is False
    assert user_turn_is_meaningful("Hi") is False
    assert user_turn_is_meaningful("thanks") is False
    assert user_turn_is_meaningful("yeah yeah yeah") is False


def test_advancing_rep_line_is_meaningful():
    assert user_turn_is_meaningful("What don't you like about your current vehicle?") is True
    assert user_turn_is_meaningful("Can we talk about financing options today?") is True


def test_six_second_greeting_only_is_incomplete():
    transcript = [
        {"role": "assistant", "content": "Hi, this is Jordan from the dealership."},
        {"role": "user", "content": "Hello there"},
    ]
    gate = assess_gradeability(
        transcript,
        6,
        session_metadata={"mode": "scenario_practice"},
    )
    assert gate.status == "incomplete"
    assert gate.is_gradeable is False
    assert gate.meaningful_turns == 0
    assert "insufficient conversation" in gate.message.lower()
    assert gate.as_metadata()["overall_score_suppressed"] is True


def test_two_minutes_filler_is_incomplete():
    transcript = [
        {"role": "assistant", "content": "Hello?"},
        {"role": "user", "content": "um"},
        {"role": "user", "content": "okay"},
        {"role": "user", "content": "hi"},
    ]
    gate = assess_gradeability(transcript, 120, session_metadata={"mode": "scenario_practice"})
    assert gate.status == "incomplete"
    assert gate.meaningful_turns == 0


def test_gradeable_when_duration_and_two_meaningful_turns():
    transcript = [
        {"role": "assistant", "content": "Thanks for calling."},
        {"role": "user", "content": "I am shopping for a midsize SUV this weekend."},
        {"role": "assistant", "content": "What matters most on the payment?"},
        {"role": "user", "content": "We need to stay under five hundred a month total."},
    ]
    gate = assess_gradeability(transcript, 45, session_metadata={"mode": "scenario_practice"})
    assert gate.status == "gradeable"
    assert gate.meaningful_turns >= 2
    assert gate.is_gradeable is True


def test_custom_drill_thresholds_from_metadata():
    transcript = [
        {"role": "user", "content": "I want to practice my opening line with you now."},
    ]
    gate = assess_gradeability(
        transcript,
        8,
        session_metadata={
            "mode": "scenario_practice",
            "gradeability_min_seconds": 5,
            "gradeability_min_meaningful_turns": 1,
        },
    )
    assert gate.status == "gradeable"


def test_corrupt_speakers_are_unavailable():
    transcript = [
        {"content": "Something happened but nobody labeled the speaker."},
        {"content": "Another unlabeled line with enough words to look real."},
    ]
    gate = assess_gradeability(transcript, 40, session_metadata={"mode": "scenario_practice"})
    assert gate.status == "evaluation_unavailable"
