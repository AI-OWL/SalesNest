"""Tests for role-aware coach spoken beat plans."""

from app.features.hatch_courses.tutor_enrichments.spoken_beats import (
    flatten_spoken_beat_plan,
    resolve_coach_screen_role,
    spoken_beat_plan_rows,
    _pick_fallback_teach,
    _validate_teach_picks,
)


def test_resolve_examples_from_block_type():
    assert resolve_coach_screen_role("read_pitch_examples") == "examples"
    assert resolve_coach_screen_role("read_company_who_we_are") == "teaching"


def test_validate_teach_picks_requires_verbatim():
    candidates = [
        "SalesNest helps reps practice before live calls.",
        "That builds confidence with real buyers.",
    ]
    assert _validate_teach_picks(
        ["SalesNest helps reps practice before live calls."],
        candidates,
    ) == [candidates[0]]
    assert _validate_teach_picks(["A paraphrased line that is not in the body."], candidates) == []


def test_fallback_teach_skips_short_lines():
    assert _pick_fallback_teach(["Too short."]) == []
    long = "SalesNest is a B2B platform that helps teams practice realistic buyer conversations before live calls."
    assert _pick_fallback_teach([long]) == [long]


def test_flatten_plan_order():
    plan = {
        "open": "Let's look at how this shows up on a real call.",
        "teach": ["SalesNest helps reps practice before live calls."],
        "close": "Alright — let's put that to use.",
    }
    assert flatten_spoken_beat_plan(plan) == [
        plan["open"],
        plan["teach"][0],
        plan["close"],
    ]
    rows = spoken_beat_plan_rows(plan)
    assert [r["role"] for r in rows] == ["open", "teach", "close"]


def test_practice_block_type_and_fallback_beats():
    from app.features.hatch_courses.tutor_enrichments.spoken_beats import (
        fallback_practice_coach_beats,
        is_practice_block_type,
    )

    assert is_practice_block_type("checkpoint_fill_blank")
    assert is_practice_block_type("activity_pitch_judge")
    assert not is_practice_block_type("read_core")

    fb = fallback_practice_coach_beats(
        "checkpoint_fill_blank",
        {},
        lesson_title="Discovery",
    )
    assert len(fb["spokenBeats"]) == 2
    assert "blank" in fb["spokenBeats"][1].lower()
    assert fb["spokenBeatsOnWrong"]
    assert fb["spokenBeatsOnCorrect"]
    assert any(r["role"] == "monitor_wrong" for r in fb["spokenBeatPlan"])
