"""Hatch learning / certification prompts."""

from .render import (
    build_certification_voice_instructions,
    default_opening_line,
    render_hatch_call_persona_prompt,
    render_hatch_curriculum_context,
)

__all__ = [
    "build_certification_voice_instructions",
    "default_opening_line",
    "render_hatch_curriculum_context",
    "render_hatch_call_persona_prompt",
]
