from app.features.training.session_visibility import is_visible_practice_session
from app.voice.livekit.transcript import transcript_has_speech


def test_transcript_has_speech_empty():
    assert transcript_has_speech([]) is False
    assert transcript_has_speech(None) is False
    assert transcript_has_speech([{"role": "assistant", "text": "Hi, this is Jordan."}]) is False
    assert transcript_has_speech([{"role": "assistant", "content": "   "}]) is False
    assert transcript_has_speech([{"content": "Opening line"}]) is False


def test_transcript_has_speech_detects_learner_turns():
    assert transcript_has_speech([{"role": "user", "text": "Hello there"}]) is True
    assert transcript_has_speech([{"role": "user", "content": "Can we talk next week?"}]) is True


def test_ghost_preview_rows_are_hidden():
    assert (
        is_visible_practice_session(status="in_progress", duration_seconds=0, has_score=False)
        is False
    )
    assert (
        is_visible_practice_session(status="abandoned", duration_seconds=0, has_score=False)
        is False
    )
    assert (
        is_visible_practice_session(status="completed", duration_seconds=0, has_score=False)
        is False
    )


def test_real_or_scoring_sessions_are_visible():
    assert (
        is_visible_practice_session(status="completed", duration_seconds=42, has_score=False)
        is True
    )
    assert (
        is_visible_practice_session(status="completed", duration_seconds=0, has_score=True) is True
    )
    assert (
        is_visible_practice_session(status="in_progress", duration_seconds=30, has_score=False)
        is True
    )
