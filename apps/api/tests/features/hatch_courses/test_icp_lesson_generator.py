"""ICP lesson bundle heuristics."""

import pytest

from app.ai_orchestrator.hatch.icp_understanding.lesson_generator import (
    ICP_BLOCK_TYPES,
    _heuristic_prospect,
    generate_icp_bundle,
)


def test_icp_block_types_cover_wireframe_lessons():
    assert "read_icp_prospect" in ICP_BLOCK_TYPES
    assert "read_icp_pain_examples" in ICP_BLOCK_TYPES
    assert "read_icp_communication" in ICP_BLOCK_TYPES
    assert "read_icp_personality_dominant" in ICP_BLOCK_TYPES
    assert "module_assessment" in ICP_BLOCK_TYPES


def test_heuristic_prospect_has_three_columns():
    payload = _heuristic_prospect("Acme Corp")
    assert len(payload["columns"]) == 3


@pytest.mark.asyncio
async def test_generate_icp_bundle_has_all_screens(monkeypatch):
    from uuid import uuid4

    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.icp_understanding.lesson_generator.build_full_generation_context",
        lambda _oid: "COMPANY: Acme Corp\nPRODUCT: widgets",
    )

    async def _no_llm(*_a, **_k):
        raise RuntimeError("no llm in test")

    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.icp_understanding.lesson_generator.openai_chat_json",
        _no_llm,
    )

    bundle = await generate_icp_bundle(uuid4())
    for bt in (
        "read_icp_prospect",
        "read_icp_examples",
        "read_icp_pain",
        "read_icp_emotions",
        "read_icp_communication",
        "read_icp_personality_influencer",
        "quiz",
    ):
        assert bt in bundle
        assert bundle[bt]


def test_personality_profile_shape():
    from app.ai_orchestrator.hatch.icp_understanding.lesson_generator import (
        _heuristic_personality_profiles,
    )

    profiles = _heuristic_personality_profiles()
    dom = profiles["read_icp_personality_dominant"]
    assert dom["title"] == "The Dominant"
    assert len(dom["traits"]) >= 3
    assert len(dom["whatThisSoundsLike"]) >= 3
