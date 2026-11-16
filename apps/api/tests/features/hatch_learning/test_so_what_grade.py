from app.features.hatch_learning.so_what_grade import (
    _PASS_SCORE_FLOOR,
    _heuristic_grade,
    _normalize_result,
    looks_like_gibberish,
)


def test_gibberish_rejected():
    assert looks_like_gibberish("asdf qwerty")
    assert looks_like_gibberish("xxx")
    assert not looks_like_gibberish("reps practice objections before live calls")


def test_heuristic_rejects_generic_and_requires_dna_when_present():
    dna = "Sales Nest helps enterprise VP Sales cut ramp time with voice roleplay and ICP coaching."
    weak = _heuristic_grade(
        feature="Hatch roleplay",
        answer="It helps them improve and saves time.",
        level=0,
        dna_snippet=dna,
    )
    assert weak["passed"] is False

    strong = _heuristic_grade(
        feature="Hatch roleplay",
        answer=(
            "Buyers cut ramp time because reps practice objections in voice roleplay "
            "before they risk live pipeline with a VP of Sales."
        ),
        level=0,
        dna_snippet=dna,
    )
    assert strong["passed"] is True
    assert strong["score"] >= _PASS_SCORE_FLOOR


def test_normalize_never_passes_below_floor():
    soft = _normalize_result(
        {"passed": True, "score": 62, "feedback": "ok", "tip": ""},
        default_pass_feedback="pass",
        default_fail_feedback="fail",
        level=0,
    )
    assert soft["passed"] is False
    assert soft["score"] == 62
    assert soft["model_answer"]
    assert soft["why"]


def test_heuristic_fail_includes_model_answer_and_why():
    weak = _heuristic_grade(
        feature="Hatch roleplay",
        answer="ok cool",
        level=1,
        dna_snippet="",
    )
    assert weak["passed"] is False
    assert weak["model_answer"]
    assert weak["why"]
