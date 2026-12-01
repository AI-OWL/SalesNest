"""Supervised in-module practice voice instructions (cooperative buyer, not certification)."""

from __future__ import annotations

from typing import Any

from app.prompts.loader import render_prompt


def build_supervised_practice_voice_instructions(
    practice_payload: dict[str, Any],
    lesson_digest: str,
) -> str:
    """Buyer behavior for hatch_module_practice — softer than certification."""
    pattern: list[str] = []
    raw = practice_payload.get("responsePattern")
    if isinstance(raw, list):
        pattern = [str(x).strip() for x in raw if str(x).strip()]
    if not pattern:
        raw_obj = practice_payload.get("objectives")
        if isinstance(raw_obj, list):
            pattern = [str(x).strip() for x in raw_obj[:3] if str(x).strip()]
    pattern_block = "\n".join(f"{i + 1}. {line}" for i, line in enumerate(pattern[:3]))

    return render_prompt(
        "hatch/module_practice_supervised.j2",
        {
            "lesson_digest": lesson_digest or "(No lesson digest available.)",
            "pattern_block": pattern_block or "1. Listen\n2. Respond clearly\n3. Confirm next step",
            "primary_objection": str(practice_payload.get("primaryObjection") or "").strip(),
        },
    )