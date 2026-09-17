"""Render buyer emotional-state prompt blocks."""

from __future__ import annotations

from typing import Any, Mapping, Optional

from app.prompts.loader import render_prompt
from app.voice.emotion.buyer_emotional_state import (
    EmotionalState,
    normalize_difficulty,
    normalize_disc,
    normalize_state,
)


def render_emotional_state_instructions(
    *,
    emotional_state: EmotionalState | str,
    disc_type: str = "S",
    difficulty: str = "medium",
    assessment_ceiling: bool = False,
    scenario_type: str = "cold_call",
) -> str:
    state = normalize_state(emotional_state)
    disc = normalize_disc(disc_type)
    diff = normalize_difficulty(difficulty)
    stype = (scenario_type or "cold_call").strip() or "cold_call"
    return render_prompt(
        "voice/emotional_state_instructions.j2",
        {
            "emotional_state": state.value,
            "disc_type": disc,
            "difficulty": diff,
            "assessment_ceiling": bool(assessment_ceiling),
            "scenario_type": stype,
        },
    ).strip()


def render_emotional_state_from_metadata(meta: Optional[Mapping[str, Any]]) -> str:
    if not meta:
        return ""
    state = meta.get("emotional_state") or meta.get("initial_emotional_state")
    if not state:
        return ""
    assessment = str(meta.get("mode") or "") == "hatch_module_assessment"
    ceiling_open = str(meta.get("emotion_ceiling") or "").lower() == "open"
    return render_emotional_state_instructions(
        emotional_state=str(state),
        disc_type=str(meta.get("emotion_disc_type") or meta.get("disc_type") or "S"),
        difficulty=str(meta.get("emotion_difficulty") or meta.get("difficulty") or "medium"),
        assessment_ceiling=assessment or ceiling_open,
        scenario_type=str(meta.get("scenario_type") or "cold_call"),
    )
