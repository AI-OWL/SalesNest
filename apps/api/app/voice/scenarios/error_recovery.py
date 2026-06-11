"""
Error Recovery — Handles STT, LLM, and TTS failures gracefully.
"""

import random
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

STT_FAILURE_PHRASES = [
    "Sorry, I couldn't hear that clearly — could you try saying it again, a little louder?",
    "I had trouble picking that up. Could you speak a bit clearer and try once more?",
    "Apologies — I missed that. Please go ahead and say it again.",
    "I didn't catch that one — could you repeat it for me?",
]

LOW_CONFIDENCE_PHRASES = [
    "Could you say that once more? I want to make sure I got every word.",
    "I think I caught most of it, but could you repeat that just to be sure?",
    "Sorry, you might have been a little quiet — could you say that again?",
    "I'm not quite sure I heard that right — could you repeat it, nice and clear?",
]

LLM_FAILURE_PHRASES = [
    "Give me just a moment — I want to make sure I give you the right answer.",
    "One second — let me think through that properly.",
    "Bear with me a moment — I'm just working through that.",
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
    from app.voice.config import voice_settings
    from app.voice.core.tts_engine import TTSEngine

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    session.mark_bot_speech_start()
    await tts.stream_sentence(text, session)
    session.bot_speaking = False
