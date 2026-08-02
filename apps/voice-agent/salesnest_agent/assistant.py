"""SalesNest prospect voice agent — instructions loaded from API per training session."""

from __future__ import annotations

import logging
from typing import Any

from livekit.agents import Agent

logger = logging.getLogger("salesnest-voice")


class SalesNestProspectAgent(Agent):
    """
    The AI voice on training calls — always the CUSTOMER / PROSPECT, never the sales rep.

    Instructions (system prompt) are built by apps/api from scenario metadata:
    Training Hub scenarios, Hatch module assessments, playground presets, etc.
    """

    def __init__(self, config: dict[str, Any]) -> None:
        instructions = (config.get("system_prompt") or "").strip() or (
            "You are the customer on a sales phone call — not the salesperson. "
            "Stay in character as a realistic prospect. "
            "Keep replies to 1-3 short spoken sentences. No markdown or emojis."
        )
        super().__init__(instructions=instructions)
        self._config = config
        self._opening = (config.get("opening_line") or "").strip()
        self._greeted = False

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
            # Trainee called you — brief callee pickup only; let them open as the sales rep.
            await self.session.generate_reply(
                instructions=(
                    "You just answered the phone as the CUSTOMER / prospect (not the salesperson). "
                    "Say only a short pickup: hello, your first name, or 'who is this?' — "
                    "one brief sentence. Do not pitch, do not explain their company, and do not "
                    "run a sales agenda. Then wait for them to speak."
                )
            )
            return
        await self.session.generate_reply(
            instructions=(
                "You placed this call as the CUSTOMER / prospect — not the salesperson. "
                "Open in one short sentence with why you called. Use only your own name — "
                "never say you are from their dealership or company, and never pitch their products."
            )
        )
