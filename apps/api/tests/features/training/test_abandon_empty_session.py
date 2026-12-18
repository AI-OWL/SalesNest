from app.features.scoring.gradeability import assess_gradeability
from app.features.training.session_visibility import is_visible_practice_session
from app.features.training.voice_persona_bridge import resolve_livekit_voice_gender
from app.voice.livekit.transcript import learner_speech_summary, transcript_has_speech


def test_transcript_has_speech_empty():
    assert transcript_has_speech([]) is False
    assert transcript_has_speech(None) is False
    assert transcript_has_speech([{"role": "assistant", "text": "Hi, this is Jordan."}]) is False
    assert transcript_has_speech([{"role": "assistant", "content": "   "}]) is False
    assert transcript_has_speech([{"content": "Opening line"}]) is False


def test_transcript_has_speech_rejects_stt_junk_and_greetings():
    assert transcript_has_speech([{"role": "user", "text": "um"}]) is False
    assert transcript_has_speech([{"role": "user", "content": "..."}]) is False
    assert transcript_has_speech([{"role": "user", "text": "Hi"}]) is False
    assert transcript_has_speech([{"role": "user", "text": "okay"}]) is False
    assert transcript_has_speech([{"role": "user", "text": "Hello there"}]) is False


def test_transcript_has_speech_detects_learner_turns():
    assert (
        transcript_has_speech([{"role": "user", "text": "Can we talk about next week options?"}])
        is True
    )
    assert (
        transcript_has_speech(
            [{"role": "user", "content": "I need something under five hundred a month."}]
        )
        is True
    )


def test_learner_speech_summary_counts_meaningful():
    summary = learner_speech_summary(
        [
            {"role": "assistant", "content": "Hello?"},
            {"role": "user", "content": "um"},
            {"role": "user", "content": "Thanks for taking my call about financing today."},
        ]
    )
    assert summary["user_turns"] == 2
    assert summary["meaningful_turns"] == 1


def test_six_second_call_gate_matches_acceptance():
    gate = assess_gradeability(
        [{"role": "assistant", "content": "Hi"}, {"role": "user", "content": "Hello there"}],
        6,
        session_metadata={"mode": "scenario_practice"},
    )
    assert gate.status == "incomplete"
    assert gate.is_gradeable is False


def test_resolve_livekit_voice_gender_from_metadata_and_name():
    assert (
        resolve_livekit_voice_gender(
            persona=None,
            session_metadata={"persona_gender": "male", "persona_name": "Alex"},
        )
        == "male"
    )
    assert (
        resolve_livekit_voice_gender(
            persona=None,
            session_metadata={"preferred_openai_voice": "nova"},
            display_name="Unknown",
        )
        == "female"
    )
    assert (
        resolve_livekit_voice_gender(
            persona=None,
            session_metadata={},
            display_name="Jennifer Walsh",
        )
        == "female"
    )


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
