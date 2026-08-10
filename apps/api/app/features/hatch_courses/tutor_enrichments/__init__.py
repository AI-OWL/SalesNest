"""Tutor enrichments applied during Hatch content generation (spoken beats, etc.)."""

from .short_reads import shorten_read_payload
from .spoken_beats import (
    attach_spoken_beats,
    fallback_practice_coach_beats,
    generate_spoken_beat_plan,
    generate_spoken_beats,
    is_practice_block_type,
    is_read_block_type,
    maybe_attach_spoken_beats,
    resolve_coach_screen_role,
    split_body_into_sentences,
)

__all__ = [
    "attach_spoken_beats",
    "fallback_practice_coach_beats",
    "generate_spoken_beat_plan",
    "generate_spoken_beats",
    "is_practice_block_type",
    "is_read_block_type",
    "maybe_attach_spoken_beats",
    "resolve_coach_screen_role",
    "shorten_read_payload",
    "split_body_into_sentences",
]
