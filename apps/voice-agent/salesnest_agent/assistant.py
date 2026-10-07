"""SalesNest prospect voice agent — instructions loaded from API per training session."""

from __future__ import annotations

import logging
from typing import Any

from livekit.agents import Agent, llm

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
    """

    def __init__(self, config: dict[str, Any]) -> None:
        instructions = (config.get("system_prompt") or "").strip() or _FALLBACK_INSTRUCTIONS
        instructions = ensure_customer_isolation(instructions)
        super().__init__(instructions=instructions)
        self._config = config
        self._opening = (config.get("opening_line") or "").strip()
        self._greeted = False

    async def on_user_turn_completed(
        self, turn_ctx: llm.ChatContext, new_message: llm.ChatMessage
    ) -> None:
        """Keep breath, pitch, and buyer role on every turn, before the LLM answers."""
        reminder = (self._config.get("prosody_reminder") or "").strip()
        if reminder:
            turn_ctx.add_message(role="system", content=reminder)
        text = _message_text(new_message)
        if not detects_role_swap_attempt(text):
            return
        logger.info("role_swap_attempt_blocked text=%s", text[:160])
        turn_ctx.add_message(role="system", content=ROLE_SWAP_REFUSAL_REMINDER)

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
        pickup = (self._config.get("opening_pickup_instructions") or "").strip()
        if direction == "outbound":
            await self.session.generate_reply(
                instructions=(
                    "You just answered the phone as the CUSTOMER / prospect (not the salesperson). "
                    "Do not pitch, explain their company, say you are from their dealership, "
                    "or run a sales agenda. Then wait for them to speak. "
                    + (pickup or (
                        "First line only: plain hello, your first name, or 'who is this?' — "
                        "no sighs or breath cues."
                    ))
                )
            )
            return
        await self.session.generate_reply(
            instructions=(
                "You placed this call as the CUSTOMER / prospect — not the salesperson. "
                "Open in one short sentence with why YOU called (your need as a buyer). "
                "Use only your own name — never say you are from their dealership or company, "
                "never pitch their products, and never ask how you can help them. "
                + (pickup or "No [sigh] or breath cues on this first line.")
            )
        )
