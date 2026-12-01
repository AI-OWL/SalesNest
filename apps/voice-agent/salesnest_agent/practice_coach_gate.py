"""Whether the voice worker may call practice-coach-hint (no LiveKit deps)."""

from __future__ import annotations

HATCH_MODULE_PRACTICE_MODE = "hatch_module_practice"


def should_schedule_practice_coach_hint(session_mode: str | None) -> bool:
    return str(session_mode or "").strip() == HATCH_MODULE_PRACTICE_MODE