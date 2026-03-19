"""
Tests for ConversationSession state machine.
"""

import asyncio
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from voice.core.session import ConversationSession, State, LEGAL_TRANSITIONS


def _make_session() -> ConversationSession:
    ws = AsyncMock()
    persona = {"name": "TestBot", "role": "Test"}
    ocean = {"O": 60, "C": 60, "E": 60, "A": 60, "N": 40}
    voice_params = {
        "openai_voice": "alloy",
        "speech_rate": "100%",
        "response_start_delay_ms": 0,
        "between_sentence_pause_ms": 120,
        "barge_in_yield_phrases": [],
        "silence_style": "neutral",
        "opening_style": "default",
        "closing_style": "warm",
    }
    session = ConversationSession(ws=ws, persona=persona, ocean=ocean, voice_params=voice_params)
    session.silence_handler = MagicMock()
    session.silence_handler.reset = MagicMock()
    session.silence_handler.stop = MagicMock()
    return session


class TestLegalTransitions:
    """All legal transitions must succeed (return True)."""

    @pytest.mark.parametrize("from_state,to_states", [
        (State.IDLE,            [State.OPENING]),
        (State.OPENING,         [State.LISTENING]),
        (State.LISTENING,       [State.USER_SPEAKING, State.SILENCE_RECOVERY, State.CLOSING]),
        (State.USER_SPEAKING,   [State.PROCESSING, State.SILENCE_RECOVERY]),
        (State.PROCESSING,      [State.BOT_SPEAKING, State.CLOSING, State.LISTENING]),
        (State.BOT_SPEAKING,    [State.LISTENING, State.BARGE_IN]),
        (State.BARGE_IN,        [State.LISTENING]),
        (State.SILENCE_RECOVERY,[State.LISTENING, State.PROCESSING, State.CLOSING]),
        (State.CLOSING,         [State.ENDED]),
    ])
    def test_legal_transitions(self, from_state, to_states):
        for to_state in to_states:
            s = _make_session()
            s.state = from_state
            result = s.transition(to_state)
            assert result is True, f"{from_state} → {to_state} should succeed"
            assert s.state == to_state


class TestIllegalTransitions:
    """All illegal transitions must be silently ignored (return False, state unchanged)."""

    @pytest.mark.parametrize("from_state,to_state", [
        (State.IDLE, State.ENDED),
        (State.IDLE, State.BARGE_IN),
        (State.LISTENING, State.ENDED),
        (State.LISTENING, State.IDLE),
        (State.ENDED, State.LISTENING),
        (State.ENDED, State.IDLE),
        (State.BOT_SPEAKING, State.PROCESSING),
        (State.CLOSING, State.LISTENING),
    ])
    def test_illegal_transitions(self, from_state, to_state):
        s = _make_session()
        s.state = from_state
        result = s.transition(to_state)
        assert result is False, f"{from_state} → {to_state} should be rejected"
        assert s.state == from_state, f"State should not change on illegal transition"


class TestBargeinCancellation:
    """cancel_bot_speech must cancel tasks and reset flags."""

    @pytest.mark.asyncio
    async def test_barge_in_cancels_tasks(self):
        s = _make_session()
        s.bot_speaking = True

        # Create real tasks that can be cancelled
        async def _long_running():
            await asyncio.sleep(100)

        s.llm_task = asyncio.create_task(_long_running())
        s.tts_task = asyncio.create_task(_long_running())

        await s.cancel_bot_speech()

        assert s.bot_speaking is False
        assert s.llm_task is None
        assert s.tts_task is None


class TestHistoryCompression:
    def test_history_does_not_grow_unbounded(self):
        from voice.memory.conversation_history import ConversationHistory
        s = _make_session()
        # Use ConversationHistory so compression works correctly
        s.history = ConversationHistory("You are a test assistant.", window=20)
        for i in range(30):
            s.history.add_user(f"user message {i}")
            s.history.add_assistant(f"assistant reply {i}")
        msgs = s.history.get()
        # Should not exceed window + system prompt + 1 summary
        assert len(msgs) <= 23, f"History grew unbounded: {len(msgs)} messages"
