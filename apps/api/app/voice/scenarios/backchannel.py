"""
Backchannel Handler — "Mm-hmm" is not a turn.

Backchannels get a brief audio acknowledgment (or nothing),
and do NOT reset the conversation or start a new LLM call.
"""

import random
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

# Very short acknowledgment sounds to play back (< 200ms each)
AUDIO_ACKS = [
    # These are short enough that TTS renders them in < 200ms
    "Mm-hmm.",
    "Yeah.",
    "Right.",
    "Mhm.",
    "Okay.",
    "",  # sometimes say nothing — very natural
    "",
]


async def acknowledge(session: "ConversationSession") -> None:
    """
    Deliver a brief audio acknowledgment for a backchannel.
    Does NOT start a new conversation turn.
    """
    from app.voice.config import voice_settings
    from app.voice.core.tts_engine import TTSEngine

    ack = random.choice(AUDIO_ACKS)
    log.debug("backchannel.ack", session_id=session.session_id, ack=ack or "<silent>")

    if ack:
        tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
        session.mark_bot_speech_start()
        await tts.stream_sentence(ack, session)
        session.bot_speaking = False
