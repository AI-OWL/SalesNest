"""Lesson generator system prompts."""

from __future__ import annotations

from app.prompts.coach.coach_voice import (
    COACH_EXAMPLE_WHY,
    COACH_FULL_CONTRACT,
    COACH_VOICE_QUIZ_FEEDBACK,
)
from app.prompts.loader import load_text

WRITER_KEYS = {
    "company_dna": "hatch/lessons/company_dna_writer.j2",
    "role_impact": "hatch/lessons/role_impact_writer.j2",
    "icp": "hatch/lessons/icp_writer.j2",
    "pitch": "hatch/lessons/pitch_writer.j2",
    "dynamic_quiz": "hatch/lessons/dynamic_quiz_writer.j2",
}


def lesson_writer_system(module_key: str) -> str:
    """Module writer + shared Hatch Coach contract (all new-hire modules 1–4 + quizzes)."""
    rel = WRITER_KEYS.get(module_key)
    if not rel:
        raise KeyError(f"No lesson writer prompt for {module_key}")
    base = load_text(rel).strip()
    return (
        f"{base}\n\n"
        f"{COACH_FULL_CONTRACT.strip()}\n\n"
        f"{COACH_VOICE_QUIZ_FEEDBACK.strip()}\n\n"
        f"{COACH_EXAMPLE_WHY.strip()}"
    )
