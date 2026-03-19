"""
Error Recovery — Handles STT, LLM, and TTS failures gracefully.
"""

import random
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

STT_FAILURE_PHRASES = [
    "Sorry, I didn't quite catch that — could you say it one more time?",
    "Apologies, I missed that — could you repeat?",
    "I'm sorry, I had a little trouble hearing you. Could you try again?",
]

LOW_CONFIDENCE_PHRASES = [
    "Sorry, could you say that once more? I want to make sure I've got it right.",
    "I'm not sure I caught all of that — could you repeat?",
    "Could you say that again? Just want to make sure I heard correctly.",
]

LLM_FAILURE_PHRASES = [
    "Give me just a moment — I want to make sure I give you the right answer.",
    "One second — let me think through that properly.",
]


async def handle_stt_failure(session: "ConversationSession") -> None:
    log.error("error.stt", session_id=session.session_id)
    await _speak(random.choice(STT_FAILURE_PHRASES), session)


async def handle_low_confidence(session: "ConversationSession") -> None:
    await _speak(random.choice(LOW_CONFIDENCE_PHRASES), session)


async def handle_llm_failure(session: "ConversationSession") -> None:
    log.error("error.llm", session_id=session.session_id)
    await _speak(random.choice(LLM_FAILURE_PHRASES), session)


async def _speak(text: str, session: "ConversationSession") -> None:
    from voice.core.tts_engine import TTSEngine
    from voice.config import voice_settings
    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    session.mark_bot_speech_start()
    await tts.stream_sentence(text, session)
    session.bot_speaking = False
