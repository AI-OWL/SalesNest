"""
Silence Handler — 5-tier cascade for handling extended silence.

Tiers:
  0-2.0s   → noop (normal thinking pause)
  3.5s     → hold phrase: "Take your time."
  8.0s     → check-in: "Are you still there?"
  12.0s    → LLM-generated re-engagement question
  18.0s    → graceful close
"""

import asyncio
import random
from typing import Optional, TYPE_CHECKING

import structlog

from voice.config import voice_settings

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


HOLD_PHRASES = {
    "gentle": [
        "Take your time.",
        "No rush at all.",
        "I'm right here.",
        "Whenever you're ready.",
    ],
    "direct": [
        "Take your time.",
        "Still there?",
    ],
    "neutral": [
        "Take your time.",
        "I'm listening.",
        "No worries — go ahead whenever.",
    ],
}

CHECK_IN_PHRASES = [
    "Are you still there?",
    "Just checking — are you with me?",
    "Hello? I'm still here if you need anything.",
    "Can you hear me okay?",
]


class SilenceHandler:
    """
    Manages silence timers for one session.
    All timers reset on every speech event.
    """

    def __init__(self, session: "ConversationSession") -> None:
        self.session = session
        self._task: Optional[asyncio.Task] = None
        self._grace_extension: float = 0.0
        self._active = False

    def start(self) -> None:
        """Begin the silence cascade. Call once when transitioning to LISTENING."""
        self._active = True
        self.reset()

    def reset(self) -> None:
        """Reset all timers. Called on every speech event."""
        if self._task and not self._task.done():
            self._task.cancel()
        if self._active:
            self._task = asyncio.create_task(self._cascade())

    def extend_grace(self, seconds: float) -> None:
        """Extend the current silence grace period (e.g. user is thinking out loud)."""
        self._grace_extension = seconds

    def stop(self) -> None:
        self._active = False
        if self._task and not self._task.done():
            self._task.cancel()

    async def _cascade(self) -> None:
        from voice.core.session import State

        try:
            # Tier 1: noop (natural thinking pause)
            await asyncio.sleep(voice_settings.SILENCE_HOLD_SEC + self._grace_extension)
            self._grace_extension = 0.0

            if self.session.state not in (State.LISTENING, State.SILENCE_RECOVERY):
                return

            # Tier 2: hold phrase
            style = self.session.voice_params.get("silence_style", "neutral")
            phrase = random.choice(HOLD_PHRASES.get(style, HOLD_PHRASES["neutral"]))
            log.info(
                "event.silence",
                session_id=self.session.session_id,
                tier="hold",
                duration_sec=voice_settings.SILENCE_HOLD_SEC,
            )
            self.session.transition(State.SILENCE_RECOVERY)
            await _speak_phrase(self.session, phrase)
            self.session.transition(State.LISTENING)

            # Tier 3: check-in
            await asyncio.sleep(
                voice_settings.SILENCE_CHECKIN_SEC - voice_settings.SILENCE_HOLD_SEC
            )
            if self.session.state not in (State.LISTENING, State.SILENCE_RECOVERY):
                return
            phrase = random.choice(CHECK_IN_PHRASES)
            log.info(
                "event.silence",
                session_id=self.session.session_id,
                tier="check_in",
                duration_sec=voice_settings.SILENCE_CHECKIN_SEC,
            )
            self.session.transition(State.SILENCE_RECOVERY)
            await _speak_phrase(self.session, phrase)
            self.session.transition(State.LISTENING)

            # Tier 4: LLM re-engagement
            await asyncio.sleep(
                voice_settings.SILENCE_REENGAGE_SEC - voice_settings.SILENCE_CHECKIN_SEC
            )
            if self.session.state not in (State.LISTENING, State.SILENCE_RECOVERY):
                return
            log.info(
                "event.silence",
                session_id=self.session.session_id,
                tier="re_engage",
                duration_sec=voice_settings.SILENCE_REENGAGE_SEC,
            )
            self.session.transition(State.SILENCE_RECOVERY)
            await _llm_reengage(self.session)
            self.session.transition(State.LISTENING)

            # Tier 5: close
            await asyncio.sleep(
                voice_settings.SILENCE_CLOSE_SEC - voice_settings.SILENCE_REENGAGE_SEC
            )
            if self.session.state in (State.LISTENING, State.SILENCE_RECOVERY):
                log.info(
                    "event.silence",
                    session_id=self.session.session_id,
                    tier="close",
                    duration_sec=voice_settings.SILENCE_CLOSE_SEC,
                )
                from voice.scenarios.conversation_closer import close_conversation
                await close_conversation(self.session, user_initiated=False)

        except asyncio.CancelledError:
            pass


async def _speak_phrase(session, text: str) -> None:
    """Helper — stream a phrase to the client."""
    from voice.core.tts_engine import TTSEngine
    from voice.config import voice_settings as vs
    tts = TTSEngine(provider=vs.TTS_PROVIDER)
    await tts.stream_sentence(text, session)


async def _llm_reengage(session) -> None:
    """Generate a fresh re-engagement question via LLM."""
    from voice.core.llm_client import stream_llm

    name = session.persona.get("name", "I")
    last_turn = session.last_bot_text or "our conversation"

    messages = [
        {
            "role": "system",
            "content": (
                f"You are {name}. The user has been silent for 12 seconds. "
                f"Last exchange: \"{last_turn[:120]}\". "
                "Generate ONE natural re-engagement phrase (max 10 words). "
                "Do NOT ask 'Are you still there?' — that was already asked. "
                "Good: 'Did that make sense?' / 'Is there anything I can clarify?' "
                "Bad: 'Hello?' / 'Can you hear me?'"
            ),
        }
    ]

    text = ""
    async for token in stream_llm(messages, session):
        text += token

    if text.strip():
        await _speak_phrase(session, text.strip())
