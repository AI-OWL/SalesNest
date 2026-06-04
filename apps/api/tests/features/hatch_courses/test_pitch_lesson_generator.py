"""Pitch lesson bundle."""

import pytest

from app.ai_orchestrator.hatch.pitch.lesson_generator import (
    PITCH_BLOCK_TYPES,
    generate_pitch_bundle,
)


def test_pitch_block_types():
    assert "read_pitch_structure" in PITCH_BLOCK_TYPES
    assert "activity_pitch_judge" in PITCH_BLOCK_TYPES


@pytest.mark.asyncio
async def test_generate_pitch_bundle():
    from uuid import uuid4

    bundle = await generate_pitch_bundle(uuid4())
    assert bundle["read_pitch_examples"]["cards"]
    assert bundle["activity_pitch_judge"]["pitches"]
    assert len(bundle["activity_so_what"]["soWhatPrompts"]) == 3
