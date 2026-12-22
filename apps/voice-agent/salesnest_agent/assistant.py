"""SalesNest prospect voice agent — instructions loaded from API per training session."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterable, Awaitable, Callable
from typing import Annotated, Any

from livekit.agents import (
    Agent,
    ModelSettings,
    RunContext,
    StopResponse,
    function_tool,
    llm,
)

from salesnest_agent.opening_rules import build_greeting_instructions
from salesnest_agent.role_isolation import (
    ROLE_SWAP_REFUSAL_REMINDER,
    detects_role_swap_attempt,
    ensure_customer_isolation,
)
from salesnest_agent.tts_sanitize import strip_stage_directions

logger = logging.getLogger("salesnest-voice")

_FALLBACK_INSTRUCTIONS = (
    "You are the CUSTOMER / PROSPECT on a sales practice phone call — not the salesperson. "
    "The human is the sales professional in training. Stay in character as a realistic buyer. "
    "Never say you work at their dealership or company, never pitch their products, "
    "and never open with 'how can I help you'. "
    "Keep replies to 1-3 spoken sentences; answer discovery questions with real detail. "
    "Never write stage directions like [sigh], [breath], or the bare words sigh/breath — "
    "express emotion in how you speak, not by naming it. "
    "If a next step is agreed, wrap up — do not pile on objections. "
    "No markdown or emojis."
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

    Supports:
    - Personality & difficulty-driven human tonality
    - Direct-scenario vs full-call opening behavior
    - Realistic customer hang-up tool (arrogant hang-up when irritated, or natural close)
    """

    def __init__(
        self,
        config: dict[str, Any],
        *,
        on_call_end: Callable[[str, str], Awaitable[None]] | None = None,
    ) -> None:
        instructions = (
            config.get("system_prompt") or ""
        ).strip() or _FALLBACK_INSTRUCTIONS
        instructions = ensure_customer_isolation(instructions)
        super().__init__(instructions=instructions)
        self._config = config
        self._opening = (config.get("opening_line") or "").strip()
        self._greeted = False
        self._on_call_end = on_call_end
        self._ending_call = False

    @property
    def greeted(self) -> bool:
        return self._greeted

    @function_tool()
    async def hang_up_call(
        self,
        context: RunContext,
        reason: Annotated[
            str,
            "Why you are ending the call: 'customer_hung_up_irritated' when the rep annoyed, "
            "disrespected, or pushed you too hard; 'natural_close' when the call wrapped up naturally.",
        ],
        parting_line: Annotated[
            str,
            "Short spoken parting line if you have not already said goodbye (1 sentence max, no stage directions).",
        ] = "",
    ) -> None:
        """Hang up the phone call as the customer after delivering your parting words."""
        if self._ending_call:
            raise StopResponse()
        self._ending_call = True

        norm_reason = (reason or "").strip().lower()
        if (
            "irritat" in norm_reason
            or "rude" in norm_reason
            or "angry" in norm_reason
            or "arrogant" in norm_reason
        ):
            norm_reason = "customer_hung_up_irritated"
        elif "close" in norm_reason or "wrap" in norm_reason or "book" in norm_reason:
            norm_reason = "natural_close"
        else:
            norm_reason = "customer_hung_up_irritated"

        # Let any spoken parting line generated alongside this tool call finish playing first.
        try:
            await context.wait_for_playout()
        except Exception:
            logger.debug("wait_for_playout_skipped", exc_info=True)

        cleaned_parting = strip_stage_directions(parting_line or "").strip()
        if cleaned_parting and self._on_call_end is not None:
            # Speak only if the model didn't already speak before calling the tool.
            pass

        logger.info(
            "customer_hang_up_tool reason=%s parting=%r",
            norm_reason,
            cleaned_parting[:120],
        )
        if self._on_call_end is not None:
            await self._on_call_end(norm_reason, cleaned_parting)
        raise StopResponse()

    async def on_user_turn_completed(
        self, turn_ctx: llm.ChatContext, new_message: llm.ChatMessage
    ) -> None:
        """Keep buyer role, personality, and hangup rules active on every turn."""
        reminder = (self._config.get("prosody_reminder") or "").strip()
        if reminder:
            turn_ctx.add_message(role="system", content=reminder)
        turn_ctx.add_message(
            role="system",
            content=(
                "Speak only words a human would say on a phone — 1 to 3 natural sentences max. "
                "Never output [sigh], [breath], (sighs), or stage directions. "
                "If the rep genuinely irritates, talks down to, or wastes your time beyond your patience threshold, "
                "say a sharp parting line out loud and call `hang_up_call(reason='customer_hung_up_irritated')`."
            ),
        )
        text = _message_text(new_message)
        if not detects_role_swap_attempt(text):
            return
        logger.info("role_swap_attempt_blocked text=%s", text[:160])
        turn_ctx.add_message(role="system", content=ROLE_SWAP_REFUSAL_REMINDER)

    async def tts_node(
        self, text: AsyncIterable[str], model_settings: ModelSettings
    ) -> Any:
        """Strip stage directions before TTS so emotions are heard, never spoken."""

        async def _clean() -> AsyncIterable[str]:
            async for chunk in text:
                cleaned = strip_stage_directions(chunk)
                if cleaned:
                    yield cleaned

        return Agent.default.tts_node(self, _clean(), model_settings)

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
        call_scope = str(self._config.get("call_scope") or "full_call").strip().lower()

        if self._opening and call_scope != "direct_scenario":
            opening = strip_stage_directions(self._opening) or self._opening
            await self.session.say(opening, allow_interruptions=True)
            return

        await self.session.generate_reply(
            instructions=build_greeting_instructions(self._config)
        )
