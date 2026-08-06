"""Tests for role-aware coach spoken beat plans."""

from app.features.hatch_courses.tutor_enrichments.spoken_beats import (
    HANDOFF_ASSESSMENT,
    HANDOFF_CONTINUE,
    HANDOFF_EXAMPLES,
    HANDOFF_PRACTICE,
    _fallback_close,
    _pick_fallback_teach,
    _sanitize_affordance_line,
    _sanitize_close_for_handoff,
    _validate_teach_picks,
    classify_next_handoff,
    flatten_spoken_beat_plan,
    resolve_coach_screen_role,
    spoken_beat_plan_rows,
)


def test_resolve_examples_from_block_type():
    assert resolve_coach_screen_role("read_pitch_examples") == "examples"
    assert resolve_coach_screen_role("read_company_who_we_are") == "teaching"


def test_classify_next_handoff():
    assert classify_next_handoff("read") == HANDOFF_CONTINUE
    assert classify_next_handoff("read_company_who_we_are") == HANDOFF_CONTINUE
    assert classify_next_handoff("read_pitch_examples") == HANDOFF_EXAMPLES
    assert classify_next_handoff("checkpoint_fill_blank") == HANDOFF_PRACTICE
    assert classify_next_handoff("activity_pitch_judge") == HANDOFF_PRACTICE
    assert classify_next_handoff("quiz") == HANDOFF_PRACTICE
    assert classify_next_handoff("module_assessment") == HANDOFF_ASSESSMENT
    assert classify_next_handoff("") == "none"


def test_fallback_close_never_teases_practice_on_read_next():
    close = _fallback_close(handoff=HANDOFF_CONTINUE)
    assert "put that to use" not in close.lower()
    assert "practice" not in close.lower()
    assert _fallback_close(handoff=HANDOFF_PRACTICE).lower().find("put that to use") >= 0


def test_sanitize_close_rewrites_wrong_practice_tease():
    bad = "Alright. Let's put that to use."
    fixed = _sanitize_close_for_handoff(bad, HANDOFF_CONTINUE)
    assert "put that to use" not in fixed.lower()
    assert fixed == _fallback_close(handoff=HANDOFF_CONTINUE)


def test_sanitize_affordance_rejects_try_again_button():
    fb = "Not quite. Rethink what that choice signals, then pick a stronger move."
    assert _sanitize_affordance_line("Not quite. Try again.", fallback=fb) == fb
    assert _sanitize_affordance_line("Hit the retry button.", fallback=fb) == fb
    ok = "Not quite. Rethink what the buyer is really stuck on."
    assert _sanitize_affordance_line(ok, fallback=fb) == ok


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
        "close": "Alright. Let's keep going.",
    }
    assert flatten_spoken_beat_plan(plan) == [
        plan["open"],
        plan["teach"][0],
        plan["close"],
    ]
    rows = spoken_beat_plan_rows(plan)
    assert [r["role"] for r in rows] == ["open", "teach", "close"]


def test_lint_overlong_coach_beats():
    from app.features.hatch_courses.tutor_enrichments.spoken_beats import (
        COACH_CLEAN_BEAT_MAX_LEN,
        lint_overlong_coach_beats,
    )

    short = "Alright. Let's keep going."
    long = "x" * (COACH_CLEAN_BEAT_MAX_LEN + 40)
    over = lint_overlong_coach_beats([short, long], context="test")
    assert len(over) == 1
    assert over[0]["index"] == 1
    assert over[0]["length"] == len(long)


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
    assert "try again" not in fb["spokenBeatsOnWrong"][0].lower()
    assert fb["spokenBeatsOnCorrect"]
    assert any(r["role"] == "monitor_wrong" for r in fb["spokenBeatPlan"])
