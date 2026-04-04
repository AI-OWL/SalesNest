from app.features.feedback.feedback_text_filters import (
    filter_feedback_string_list,
    filter_user_turn_coaching,
    user_snippet_in_transcript,
)


def test_filter_removes_german_strength() -> None:
    out = filter_feedback_string_list(
        ["Good rapport", "Used a polite phrase in German"],
        session_id="s1",
        context="strengths",
    )
    assert out == ["Good rapport"]


def test_filter_removes_haha_artifact() -> None:
    out = filter_feedback_string_list(
        ["You said ha ha ha ha ha repeatedly"],
        session_id="s1",
        context="improvements",
    )
    assert out == []


def test_user_snippet_grounding() -> None:
    corpus = "hello this is alex calling about the listing"
    assert user_snippet_in_transcript("about the listing", corpus) is True
    assert user_snippet_in_transcript("completely fabricated line", corpus) is False


def test_filter_user_turn_coaching() -> None:
    rows = filter_user_turn_coaching(
        [
            {"user_said": "about the listing", "what_was_wrong": "x"},
            {"user_said": "nope never said this", "what_was_wrong": "y"},
        ],
        user_corpus="hello about the listing today",
        session_id="s2",
    )
    assert len(rows) == 1
    assert rows[0]["user_said"] == "about the listing"
