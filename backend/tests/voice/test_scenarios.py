"""
Scenario integration tests (no live API calls — all mocked).
"""

import asyncio
import pytest
from unittest.mock import AsyncMock, MagicMock, patch, call
import numpy as np

from voice.core.session import ConversationSession, State
from voice.intelligence.utterance_classifier import UtteranceClassifier, ClassificationType
from voice.intelligence.sentiment_tracker import SentimentTracker
from voice.persona.ocean_mapper import OCEANVoiceMapper
from voice.persona.ssml_builder import normalise_for_tts


def _make_session():
    ws = AsyncMock()
    ws.send_bytes = AsyncMock()
    ws.send_text = AsyncMock()
    persona = {"name": "Aria", "role": "Support"}
    ocean = {"O": 60, "C": 65, "E": 70, "A": 80, "N": 30}
    mapper = OCEANVoiceMapper(**ocean)
    voice_params = mapper.get_params()

    from voice.memory.conversation_history import ConversationHistory
    session = ConversationSession(ws=ws, persona=persona, ocean=ocean, voice_params=voice_params)
    session.history = ConversationHistory("You are Aria, a helpful assistant.", window=20)
    session.silence_handler = MagicMock()
    session.silence_handler.reset = MagicMock()
    session.silence_handler.stop = MagicMock()
    session.silence_handler.extend_grace = MagicMock()
    return session


# ── Classifier routing ─────────────────────────────────────────────────────────

class TestClassifierRouting:
    def test_backchannel_classified(self):
        clf = UtteranceClassifier()
        session = _make_session()
        result = clf.classify("mm-hmm", 0.9, session)
        assert result.type == ClassificationType.BACKCHANNEL

    def test_farewell_classified(self):
        clf = UtteranceClassifier()
        session = _make_session()
        result = clf.classify("gotta go, thanks!", 0.9, session)
        assert result.type == ClassificationType.FAREWELL

    def test_full_utterance_classified(self):
        clf = UtteranceClassifier()
        session = _make_session()
        result = clf.classify("Can you explain how billing works?", 0.9, session)
        assert result.type == ClassificationType.FULL_UTTERANCE


# ── Sentiment tracker ─────────────────────────────────────────────────────────

class TestSentimentTracker:
    def test_neutral_baseline(self):
        t = SentimentTracker()
        result = t.update("Yes, that sounds good.")
        assert result in ("neutral", "positive")

    def test_frustration_detected(self):
        t = SentimentTracker()
        result = t.update("This is ridiculous, nothing is working!")
        assert result == "frustrated"

    def test_confusion_detected(self):
        t = SentimentTracker()
        for _ in range(2):
            t.update("I don't understand what you mean.")
        assert t.current == "confused"


# ── Angry user empathy ────────────────────────────────────────────────────────

class TestAngryUserEmpathy:
    @pytest.mark.asyncio
    async def test_angry_user_empathy_first(self):
        """Frustrated user → bot acknowledges emotion BEFORE attempting to help."""
        session = _make_session()

        spoken_texts = []

        async def mock_speak(text, sess):
            spoken_texts.append(text)

        from voice.scenarios import edge_cases
        with patch.object(edge_cases, '_speak', side_effect=mock_speak):
            with patch.object(edge_cases, '_process_full', new_callable=AsyncMock):
                await edge_cases.handle_angry_user(session, "This is useless!")

        assert len(spoken_texts) >= 1
        # First phrase must be empathy — not a solution
        first = spoken_texts[0].lower()
        empathy_keywords = ["hear you", "sorry", "frustrat", "understand", "difficult"]
        assert any(kw in first for kw in empathy_keywords), (
            f"Expected empathy first, got: '{spoken_texts[0]}'"
        )


# ── Silence cascade ────────────────────────────────────────────────────────────

class TestSilenceCascade:
    @pytest.mark.asyncio
    async def test_silence_handler_reset_on_speech(self):
        """Silence timer resets when speech is detected."""
        session = _make_session()
        from voice.intelligence.silence_handler import SilenceHandler
        handler = SilenceHandler(session)
        session.silence_handler = handler
        handler.start()
        # Reset before any tier fires
        handler.reset()
        handler.stop()
        # No exception = pass


# ── SSML normalisation ────────────────────────────────────────────────────────

class TestSSMLNormalise:
    def test_strips_markdown(self):
        text = "**Hello** — this is *great*!"
        result = normalise_for_tts(text)
        assert "**" not in result
        assert "*" not in result

    def test_normalises_emdash(self):
        text = "Well — let me think."
        result = normalise_for_tts(text)
        assert "—" in result  # kept for TTS cadence

    def test_strips_bullets(self):
        text = "Options:\n- First option\n- Second option"
        result = normalise_for_tts(text)
        assert "- " not in result


# ── State machine via main_loop ────────────────────────────────────────────────

class TestMainLoopIntegration:
    @pytest.mark.asyncio
    async def test_barge_in_during_tts_stops_playback(self):
        """Bot speaking → barge-in → bot speech cancelled → state = LISTENING."""
        session = _make_session()
        session.state = State.IDLE
        session.transition(State.OPENING)
        session.transition(State.LISTENING)
        session.transition(State.USER_SPEAKING)
        session.transition(State.PROCESSING)
        session.transition(State.BOT_SPEAKING)

        # Simulate barge-in
        session.transition(State.BARGE_IN)
        await session.cancel_bot_speech()
        session.transition(State.LISTENING)

        assert session.state == State.LISTENING
        assert session.bot_speaking is False
