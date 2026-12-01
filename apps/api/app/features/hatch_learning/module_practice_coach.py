"""Live coach hints for hatch_module_practice (unscored, never sent to buyer)."""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any, Sequence

from pydantic import BaseModel, Field

from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)


class CoachHintLLMOut(BaseModel):
    hint: str = Field(..., max_length=160)


COACH_HINT_TIMEOUT_SEC = 5.0
COACH_HINT_MAX_WORDS = 20

_DEFAULT_PATTERN = (
    "Acknowledge their concern",
    "Ask one clarifying question",
    "Connect your point to what they care about",
)

_SYSTEM = """You are Hatch Coach beside a supervised practice call.
The sales rep just spoke. Compare their line to the module's three-step skill pattern.
Reply with ONE short hint (max 20 words): either praise what worked, or one concrete next move.
No scores, no buyer dialogue, no quotes longer than 8 words from the rep. Plain text only."""


def _word_count(text: str) -> int:
    return len(re.findall(r"\S+", text or ""))


def truncate_hint(text: str, *, max_words: int = COACH_HINT_MAX_WORDS) -> str:
    words = re.findall(r"\S+", (text or "").strip())
    if not words:
        return ""
    return " ".join(words[:max_words]).strip()


def _format_transcript(rows: Sequence[dict[str, Any]], *, limit: int = 12) -> str:
    lines: list[str] = []
    for row in list(rows)[-limit:]:
        if not isinstance(row, dict):
            continue
        role = str(row.get("role") or "").strip().lower()
        content = str(row.get("content") or row.get("text") or "").strip()
        if not content:
            continue
        who = "Rep" if role == "user" else "Buyer"
        lines.append(f"{who}: {content}")
    return "\n".join(lines) if lines else "(no transcript yet)"


def fallback_practice_coach_hint(
    *,
    turn_index: int,
    response_pattern: Sequence[str],
) -> str:
    pattern = [str(p).strip() for p in response_pattern if str(p).strip()]
    if not pattern:
        pattern = list(_DEFAULT_PATTERN)
    step = pattern[min(max(0, turn_index), len(pattern) - 1)]
    return truncate_hint(f"Next, try: {step}", max_words=COACH_HINT_MAX_WORDS)


def build_coach_user_prompt(
    *,
    rep_line: str,
    transcript: Sequence[dict[str, Any]],
    response_pattern: Sequence[str],
    module_title: str,
    scenario_brief: str,
) -> str:
    pattern = "\n".join(f"{i + 1}. {p}" for i, p in enumerate(response_pattern[:3]) if p)
    pattern_block = pattern or "1. Listen\n2. Respond\n3. Confirm"
    return (
        f"Module: {module_title}\n"
        f"Scenario: {scenario_brief or '(n/a)'}\n"
        f"Skill pattern to practice:\n{pattern_block}\n\n"
        f"Recent transcript:\n{_format_transcript(transcript)}\n\n"
        f"Rep's latest line: {rep_line.strip()}\n\n"
        "Hint:"
    )


async def generate_practice_coach_hint(
    *,
    rep_line: str,
    transcript: Sequence[dict[str, Any]],
    response_pattern: Sequence[str],
    module_title: str = "",
    scenario_brief: str = "",
    turn_index: int | None = None,
) -> str:
    line = (rep_line or "").strip()
    if not line or len(line) < 3:
        return ""
    resolved_turn = (
        int(turn_index)
        if turn_index is not None and turn_index >= 0
        else _turn_index_from_transcript(transcript)
    )
    user = build_coach_user_prompt(
        rep_line=line,
        transcript=transcript,
        response_pattern=response_pattern,
        module_title=module_title,
        scenario_brief=scenario_brief,
    )
    try:
        raw = await asyncio.wait_for(
            openai_chat_json(
                _SYSTEM + ' Return JSON: {"hint": "your one-line coach hint"}',
                user,
                model="gpt-4o-mini",
                temperature=0.25,
                timeout=COACH_HINT_TIMEOUT_SEC,
                schema_model=CoachHintLLMOut,
                schema_name="practice_coach_hint",
            ),
            timeout=COACH_HINT_TIMEOUT_SEC + 0.35,
        )
    except asyncio.TimeoutError:
        logger.info("practice_coach_hint_timeout")
        return fallback_practice_coach_hint(
            turn_index=resolved_turn,
            response_pattern=response_pattern,
        )
    except Exception as exc:
        logger.warning("practice_coach_hint_failed error=%s", exc)
        return fallback_practice_coach_hint(
            turn_index=resolved_turn,
            response_pattern=response_pattern,
        )

    hint = ""
    if isinstance(raw, dict):
        hint = str(raw.get("hint") or raw.get("content") or "").strip()
    elif isinstance(raw, str):
        hint = raw.strip()
    if not hint:
        return fallback_practice_coach_hint(
            turn_index=resolved_turn,
            response_pattern=response_pattern,
        )
    if _word_count(hint) > COACH_HINT_MAX_WORDS:
        hint = truncate_hint(hint)
    return hint


def _turn_index_from_transcript(transcript: Sequence[dict[str, Any]]) -> int:
    return max(0, sum(1 for row in transcript if str(row.get("role") or "").strip() == "user") - 1)
