from app.voice.audio.utterance_completeness import UtteranceCompletenessChecker


def test_completeness_holds_on_filler_endings():
    checker = UtteranceCompletenessChecker()
    ok, reason = checker.is_complete(
        "So I was thinking, um",
        trailing_silence_ms=800,
        utterance_duration_ms=1400,
    )
    assert not ok
    assert reason.startswith("ends_with_continuation")


def test_completeness_holds_on_you_know_fragment():
    checker = UtteranceCompletenessChecker()
    ok, reason = checker.is_complete(
        "you know",
        trailing_silence_ms=900,
        utterance_duration_ms=1200,
    )
    assert not ok
    assert reason == "ends_with_continuation_phrase"


def test_completeness_allows_clear_question():
    checker = UtteranceCompletenessChecker()
    ok, reason = checker.is_complete(
        "Can we review pricing today?",
        trailing_silence_ms=700,
        utterance_duration_ms=1600,
    )
    assert ok
    assert reason == "question_asked"
