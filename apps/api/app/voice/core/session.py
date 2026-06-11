"""
ConversationSession — Full state machine + session lifecycle.

States:
    IDLE → OPENING → LISTENING → USER_SPEAKING → PROCESSING →
    BOT_SPEAKING → BARGE_IN → SILENCE_RECOVERY → CLOSING → ENDED
"""

import asyncio
import time
import uuid
from enum import Enum
from typing import TYPE_CHECKING, Any, Dict, List, Optional

import structlog

if TYPE_CHECKING:
    from fastapi import WebSocket

log = structlog.get_logger(__name__)


class State(str, Enum):
    IDLE = "idle"
    OPENING = "opening"
    LISTENING = "listening"
    USER_SPEAKING = "user_speaking"
    PROCESSING = "processing"
    BOT_SPEAKING = "bot_speaking"
    BARGE_IN = "barge_in"
    SILENCE_RECOVERY = "silence_recovery"
    CLOSING = "closing"
    ENDED = "ended"


# Transitions match the real pipeline (VAD → STT → LLM/TTS). Missing edges caused
# state.illegal_transition spam and left session stuck in LISTENING while TTS ran.
LEGAL_TRANSITIONS: Dict[State, set] = {
    State.IDLE: {State.OPENING},
    # Allow barge-in / client interrupt during scripted opening TTS
    State.OPENING: {State.LISTENING, State.BARGE_IN},
    State.LISTENING: {
        State.USER_SPEAKING,
        State.PROCESSING,
        State.SILENCE_RECOVERY,
        State.CLOSING,
        State.BARGE_IN,
    },
    State.USER_SPEAKING: {State.PROCESSING, State.SILENCE_RECOVERY, State.LISTENING},
    State.PROCESSING: {State.BOT_SPEAKING, State.CLOSING, State.LISTENING, State.BARGE_IN},
    State.BOT_SPEAKING: {State.LISTENING, State.BARGE_IN, State.BOT_SPEAKING, State.CLOSING},
    State.BARGE_IN: {State.LISTENING},
    State.SILENCE_RECOVERY: {State.LISTENING, State.PROCESSING, State.CLOSING, State.BARGE_IN},
    State.CLOSING: {State.ENDED},
    State.ENDED: set(),
}


class ConversationSession:
    """
    Central state holder for one voice call.
    Thread-safe for asyncio (single-threaded event loop).
    """

    def __init__(
        self,
        ws: "WebSocket",
        persona: Dict[str, Any],
        ocean: Dict[str, float],
        voice_params: Dict[str, Any],
        session_id: Optional[str] = None,
        opening_line_override: Optional[str] = None,
    ) -> None:
        self.session_id: str = session_id or str(uuid.uuid4())
        self.ws = ws
        self.persona = persona  # name, role, backstory, opener_style, etc.
        self.ocean = ocean  # {O, C, E, A, N} 0-100 each
        self.voice_params = voice_params
        self.opening_line_override = opening_line_override

        # State machine
        self.state: State = State.IDLE

        # Conversation
        self.history: List[Dict[str, str]] = []  # OpenAI message format
        self.last_bot_text: str = ""
        self.turn_count: int = 0
        self.sentiment: str = "neutral"

        # Concurrency handles
        self.llm_task: Optional[asyncio.Task] = None
        self.tts_task: Optional[asyncio.Task] = None
        self.silence_task: Optional[asyncio.Task] = None
        # Serialize STT + routing only; do not hold across LLM/TTS (that blocked the next utterance for whole bot turns).
        self.utterance_lock: asyncio.Lock = asyncio.Lock()
        # At most one main-line generation (process_full_utterance) at a time; paired with cancel_bot_speech preemption.
        self.generation_lock: asyncio.Lock = asyncio.Lock()

        # Audio state
        self.bot_speaking: bool = False
        self.bot_speech_start_ts: float = 0.0  # epoch seconds when bot started speaking
        self.barge_in_grace: bool = False  # True during first 150ms of bot speech
        self.last_speech_ts: float = time.monotonic()

        # Timing
        self.session_start_ts: float = time.monotonic()

        # STT language (can be updated mid-call)
        self.stt_language: str = "en-US"

        # Silence handler reference (set externally after construction)
        self.silence_handler: Any = None

        # Ignore mic utterances until this time (epoch sec) — cuts acoustic echo after TTS.
        self._ignore_mic_until: float = 0.0

        # Incomplete STT fragments (wait for continuation before LLM).
        self._pending_user_transcript: str = ""
        self._consecutive_incomplete_turns: int = 0

        log.info(
            "session.created",
            session_id=self.session_id,
            persona=persona.get("name"),
            ocean=ocean,
        )

    # ── State machine ────────────────────────────────────────────────────────

    def transition(self, new_state: State) -> bool:
        """
        Attempt to transition to new_state.
        Silently ignores illegal transitions (returns False).
        Returns True on success.
        """
        allowed = LEGAL_TRANSITIONS.get(self.state, set())
        if new_state not in allowed:
            log.warning(
                "state.illegal_transition",
                session_id=self.session_id,
                from_state=self.state,
                to_state=new_state,
            )
            return False

        old = self.state
        self.state = new_state
        log.debug(
            "state.transition",
            session_id=self.session_id,
            from_state=old,
            to_state=new_state,
        )
        return True

    # ── Bot speech management ─────────────────────────────────────────────────

    async def cancel_bot_speech(self) -> None:
        """
        Immediately halt all bot speech.  Target: complete < 20ms.
        Cancels LLM + TTS tasks and resets speaking flags.
        """
        self.bot_speaking = False
        self.barge_in_grace = False

        for attr in ("llm_task", "tts_task"):
            task: Optional[asyncio.Task] = getattr(self, attr, None)
            if task and not task.done():
                task.cancel()
                try:
                    await asyncio.wait_for(asyncio.shield(task), timeout=0.02)
                except (asyncio.CancelledError, asyncio.TimeoutError):
                    pass
            setattr(self, attr, None)

    # ── History management ────────────────────────────────────────────────────

    def add_to_history(self, role: str, content: str) -> None:
        """
        Append a turn.
        NOTE: When session.history is a ConversationHistory object (router flow),
        delegates to that object. Falls back to raw list for legacy/test use.
        """
        from app.voice.memory.conversation_history import ConversationHistory

        if isinstance(self.history, ConversationHistory):
            if role == "user":
                self.history.add_user(content)
            elif role == "assistant":
                self.history.add_assistant(content)
            else:
                self.history.add_system_note(content)
        else:
            from app.voice.config import voice_settings

            self.history.append({"role": role, "content": content})
            if len(self.history) > voice_settings.LLM_HISTORY_WINDOW + 2:
                self._compress_history()

    def _compress_history(self) -> None:
        from app.voice.config import voice_settings

        if not self.history or not isinstance(self.history, list):
            return
        system_msgs = [m for m in self.history if m["role"] == "system"]
        non_system = [m for m in self.history if m["role"] != "system"]
        keep = voice_settings.LLM_HISTORY_WINDOW
        if len(non_system) <= keep:
            return
        old_turns = non_system[: len(non_system) - keep]
        recent_turns = non_system[len(non_system) - keep :]
        summary_content = "[Earlier conversation summary] " + " | ".join(
            f"{m['role']}: {m['content'][:80]}" for m in old_turns
        )
        self.history = system_msgs + [{"role": "system", "content": summary_content}] + recent_turns

    def get_history(self) -> List[Dict[str, str]]:
        from app.voice.memory.conversation_history import ConversationHistory

        if isinstance(self.history, ConversationHistory):
            return self.history.get()
        return list(self.history)

    # ── Helpers ───────────────────────────────────────────────────────────────

    def mark_speech_event(self) -> None:
        """Called whenever user speech is detected."""
        self.last_speech_ts = time.monotonic()
        if self.silence_handler:
            self.silence_handler.reset()

    def mark_bot_speech_start(self) -> None:
        self.bot_speaking = True
        self.bot_speech_start_ts = time.monotonic()
        self.barge_in_grace = True

    def clear_barge_in_grace(self) -> None:
        self.barge_in_grace = False

    def to_summary(self) -> Dict[str, Any]:
        return {
            "session_id": self.session_id,
            "persona": self.persona.get("name"),
            "turns": self.turn_count,
            "duration_sec": round(time.monotonic() - self.session_start_ts, 1),
            "state": self.state,
            "sentiment": self.sentiment,
        }
