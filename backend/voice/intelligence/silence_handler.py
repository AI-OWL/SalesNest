"""
Silence Handler — single idle timer after the bot finishes speaking.

If the user produces no speech for SILENCE_IDLE_CLOSE_SEC, end the call with one
short warm goodbye (no stacked hold / check-in / LLM prompts — avoids dual voices
and “robotic clutter”).
"""

import asyncio
from typing import TYPE_CHECKING, Optional

import structlog

from voice.config import voice_settings

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


class SilenceHandler:
    """
    Manages one silence timer per session.
    Resets on every user speech event (mark_speech_event).
    """

    def __init__(self, session: "ConversationSession") -> None:
        self.session = session
        self._task: Optional[asyncio.Task] = None
        self._grace_extension: float = 0.0
        self._active = False

    def start(self) -> None:
        """Begin idle countdown (call when entering LISTENING after bot spoke)."""
        self._active = True
        self.reset()

    def reset(self) -> None:
        """Restart idle timer (user spoke or bot finished a turn)."""
        if self._task and not self._task.done():
            self._task.cancel()
        if self._active:
            self._task = asyncio.create_task(self._idle_close_cascade())

    def extend_grace(self, seconds: float) -> None:
        """Extra delay before idle close (e.g. user thinking fillers)."""
        self._grace_extension = seconds

    def stop(self) -> None:
        self._active = False
        if self._task and not self._task.done():
            self._task.cancel()

    async def _idle_close_cascade(self) -> None:
        from voice.core.session import State

        try:
            override = getattr(self.session, "idle_close_sec", None)
            base_idle = (
                float(override)
                if override is not None
                else float(voice_settings.SILENCE_IDLE_CLOSE_SEC)
            )
            # Training compat: negative value = no silence-based auto hangup
            if base_idle < 0:
                return
            wait = base_idle + self._grace_extension
            self._grace_extension = 0.0
            await asyncio.sleep(wait)

            if self.session.state not in (State.LISTENING, State.SILENCE_RECOVERY):
                return

            log.info(
                "event.silence_idle_close",
                session_id=self.session.session_id,
                idle_sec=wait,
            )
            from voice.intelligence.conversation_closer import close_conversation

            await close_conversation(
                self.session,
                user_initiated=False,
                play_farewell_audio=True,
                idle_timeout=True,
            )
        except asyncio.CancelledError:
            pass
