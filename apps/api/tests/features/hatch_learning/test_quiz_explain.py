from app.features.hatch_learning.quiz_explain import (
    grounded_quiz_fallback,
    is_generic_quiz_feedback,
    strip_quiz_feedback_heading,
)


def test_generic_stock_lines_are_rejected():
    assert is_generic_quiz_feedback(
        "Why this is correct: it keeps the buyer in the center and invites dialogue."
    )
    assert is_generic_quiz_feedback("Great job!")
    assert not is_generic_quiz_feedback(
        "Asking what they have already tried keeps discovery on their world, not your deck."
    )


def test_grounded_fallback_uses_this_question_and_options():
    q = "A buyer says they already looked at three tools. What do you do?"
    right = "Ask what was missing and what they still need."
    wrong = "List every integration we have."
    ok = grounded_quiz_fallback(question=q, chosen=right, correct=right, is_correct=True)
    miss = grounded_quiz_fallback(question=q, chosen=wrong, correct=right, is_correct=False)
    assert "ask what was missing" in ok.lower()
    assert "list every integration" in miss.lower()
    assert "ask what was missing" in miss.lower()
    assert not ok.endswith("and")
    assert not miss.endswith("and")
    assert "keeps the buyer in the center" not in ok.lower()
    assert "keeps the buyer in the center" not in miss.lower()


def test_heading_prefix_stripped():
    assert (
        strip_quiz_feedback_heading("Why this is correct: you asked a real discovery question.")
        == "you asked a real discovery question."
    )
