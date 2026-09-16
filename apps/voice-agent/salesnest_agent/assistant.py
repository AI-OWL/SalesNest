"""SalesNest prospect voice agent — instructions loaded from API per training session."""

from __future__ import annotations

import logging
from typing import Any, Optional

from livekit.agents import Agent, llm

from salesnest_agent.api_client import assess_emotion_turn
from salesnest_agent.role_isolation import (
    ROLE_SWAP_REFUSAL_REMINDER,
    detects_role_swap_attempt,
    ensure_customer_isolation,
)

logger = logging.getLogger("salesnest-voice")

_FALLBACK_INSTRUCTIONS = (
    "You are the CUSTOMER / PROSPECT on a sales practice phone call — not the salesperson. "
    "The human is the sales professional in training. Stay in character as a realistic buyer. "
    "Never say you work at their dealership or company, never pitch their products, "
    "and never open with 'how can I help you'. "
    "Keep replies to 1-3 short spoken sentences. No markdown or emojis."
)

# Latency tradeoff (documented): we await emotion assessment with a short timeout.
# If it finishes in time, state updates BEFORE the buyer reply. On timeout we inject
# the previous state's instructions (one-turn-behind) so audio is not blocked.
_EMOTION_AWAIT_TIMEOUT_SEC = 1.35


def _message_text(message: llm.ChatMessage) -> str:
    content = getattr(message, "content", None)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            else:
                text = getattr(item, "text", None)
                if isinstance(text, str):
                    parts.append(text)
                elif item is not None:
                    parts.append(str(item))
        return " ".join(parts)
    return str(content or "")


class SalesNestProspectAgent(Agent):
    """
    The AI voice on training calls — always the CUSTOMER / PROSPECT, never the sales rep.

    Role is isolated: user jailbreaks / "act as the sales rep" requests are refused.
    Buyer emotional state evolves via the API emotion-turn endpoint.
    """

    def __init__(self, config: dict[str, Any], *, session_id: Optional[str] = None) -> None:
        instructions = (config.get("system_prompt") or "").strip() or _FALLBACK_INSTRUCTIONS
        instructions = ensure_customer_isolation(instructions)
        super().__init__(instructions=instructions)
        self._config = config
        self._session_id = session_id or str(config.get("session_id") or "")
        self._opening = (config.get("opening_line") or "").strip()
        self._greeted = False
        self._base_instructions = instructions
        self._emotion_enabled = bool(config.get("emotion_enabled", True))
        self._emotional_state = str(config.get("emotional_state") or "neutral")
        self._initial_emotional_state = str(
            config.get("initial_emotional_state") or self._emotional_state
        )
        self._disc_type = str(config.get("disc_type") or "S")
        self._emotion_ceiling = str(config.get("emotion_ceiling") or "engaged")
        self._moment_events: list[dict[str, Any]] = []
        self._emotion_turn_log: list[dict[str, Any]] = []
        self._pending_instructions: Optional[str] = None
        self._recent_history: list[dict[str, str]] = []
        self._last_buyer_text = ""
        self._emotion_peak = self._emotional_state

    def emotion_summary(self) -> dict[str, Any]:
        return {
            "emotional_state": self._emotional_state,
            "initial_emotional_state": self._initial_emotional_state,
            "emotion_peak_state": self._emotion_peak,
            "moment_events": list(self._moment_events),
            "emotion_turn_log": list(self._emotion_turn_log),
            "emotion_disc_type": self._disc_type,
            "emotion_ceiling": self._emotion_ceiling,
        }

    async def on_user_turn_completed(
        self, turn_ctx: llm.ChatContext, new_message: llm.ChatMessage
    ) -> None:
        """Block mid-call role swaps; update buyer emotional state before reply when possible."""
        text = _message_text(new_message)
        if detects_role_swap_attempt(text):
            logger.info("role_swap_attempt_blocked text=%s", text[:160])
            turn_ctx.add_message(role="system", content=ROLE_SWAP_REFUSAL_REMINDER)

        if not self._emotion_enabled or not self._session_id or not text.strip():
            return

        import asyncio

        result: Optional[dict[str, Any]] = None
        try:
            result = await asyncio.wait_for(
                assess_emotion_turn(
                    self._session_id,
                    user_text=text,
                    recent_history=self._recent_history[-8:],
                    buyer_text=self._last_buyer_text or None,
                ),
                timeout=_EMOTION_AWAIT_TIMEOUT_SEC,
            )
        except asyncio.TimeoutError:
            logger.warning(
                "emotion_turn_timeout session_id=%s — using prior state=%s (one-turn-behind)",
                self._session_id,
                self._emotional_state,
            )
        except Exception:
            logger.exception("emotion_turn_failed session_id=%s", self._session_id)

        instructions = None
        if result and result.get("ok"):
            prev = self._emotional_state
            self._emotional_state = str(result.get("emotional_state") or prev)
            if result.get("moment_events"):
                self._moment_events = list(result["moment_events"])
            self._emotion_turn_log.append(
                {
                    "turn": result.get("turn_number"),
                    "direction": result.get("direction"),
                    "from": result.get("previous_state"),
                    "to": result.get("emotional_state"),
                    "reason": result.get("reason"),
                    "signals": result.get("signals") or [],
                    "assess_elapsed_ms": result.get("assess_elapsed_ms"),
                }
            )
            peak_order = {"guarded": 0, "neutral": 1, "open": 2, "engaged": 3}
            if peak_order.get(self._emotional_state, 0) >= peak_order.get(self._emotion_peak, 0):
                self._emotion_peak = self._emotional_state
            instructions = (result.get("instructions") or "").strip() or None
            logger.info(
                "emotion_state session_id=%s turn=%s %s→%s direction=%s elapsed_ms=%s",
                self._session_id,
                result.get("turn_number"),
                result.get("previous_state"),
                self._emotional_state,
                result.get("direction"),
                result.get("assess_elapsed_ms"),
            )
            if instructions and self._emotional_state != prev:
                try:
                    await self.update_instructions(
                        f"{self._base_instructions}\n\n{instructions}"
                    )
                except Exception:
                    logger.exception("update_instructions_failed")

        if instructions:
            turn_ctx.add_message(role="system", content=instructions)
        elif self._pending_instructions:
            turn_ctx.add_message(role="system", content=self._pending_instructions)

        self._recent_history.append({"role": "user", "content": text[:800]})

    def note_assistant_text(self, text: str) -> None:
        """Track buyer lines for objection heuristics + history window."""
        t = (text or "").strip()
        if not t:
            return
        self._last_buyer_text = t
        self._recent_history.append({"role": "assistant", "content": t[:800]})
        if len(self._recent_history) > 16:
            self._recent_history = self._recent_history[-16:]

    async def on_enter(self) -> None:
        defer = bool(self._config.get("defer_greeting"))
        if defer:
            logger.info("defer_greeting=true — waiting for client pickup")
            return
        await self._greet()

    async def on_pickup(self) -> None:
        if not self._greeted:
            await self._greet()

    async def _greet(self) -> None:
        self._greeted = True
        direction = str(self._config.get("call_direction") or "outbound").strip().lower()
        if self._opening:
            await self.session.say(self._opening, allow_interruptions=True)
            return
        if direction == "outbound":
            await self.session.generate_reply(
                instructions=(
                    "You just answered the phone as the CUSTOMER / prospect (not the salesperson). "
                    "Say only a short pickup: hello, your first name, or 'who is this?' — "
                    "one brief sentence. Do not pitch, do not explain their company, do not "
                    "say you are from their dealership, and do not run a sales agenda. "
                    "Then wait for them to speak."
                )
            )
            return
        await self.session.generate_reply(
            instructions=(
                "You placed this call as the CUSTOMER / prospect — not the salesperson. "
                "Open in one short sentence with why YOU called (your need as a buyer). "
                "Use only your own name — never say you are from their dealership or company, "
                "never pitch their products, and never ask how you can help them."
            )
        )
