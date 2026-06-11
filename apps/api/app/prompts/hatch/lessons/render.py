"""Lesson generator system prompts."""

from __future__ import annotations

from app.prompts.loader import load_text

WRITER_KEYS = {
    "company_dna": "hatch/lessons/company_dna_writer.j2",
    "role_impact": "hatch/lessons/role_impact_writer.j2",
    "icp": "hatch/lessons/icp_writer.j2",
    "pitch": "hatch/lessons/pitch_writer.j2",
    "dynamic_quiz": "hatch/lessons/dynamic_quiz_writer.j2",
}


def lesson_writer_system(module_key: str) -> str:
    rel = WRITER_KEYS.get(module_key)
    if not rel:
        raise KeyError(f"No lesson writer prompt for {module_key}")
    return load_text(rel)
