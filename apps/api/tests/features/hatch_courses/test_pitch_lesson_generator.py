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
async def test_generate_pitch_bundle(monkeypatch):
    from uuid import uuid4

    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.pitch.lesson_generator.build_full_generation_context",
        lambda _oid: "COMPANY: Acme Corp\nPRODUCT: widgets",
    )

    async def _no_llm(*_a, **_k):
        raise RuntimeError("no llm in test")

    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.pitch.lesson_generator.openai_chat_json",
        _no_llm,
    )

    bundle = await generate_pitch_bundle(uuid4())
    assert bundle["read_pitch_examples"]["cards"]
    assert bundle["activity_pitch_judge"]["pitches"]
    assert len(bundle["activity_so_what"]["soWhatPrompts"]) == 3
