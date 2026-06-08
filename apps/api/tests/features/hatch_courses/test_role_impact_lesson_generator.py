"""Role impact LLM bundle (heuristic fallback)."""

import pytest

from app.ai_orchestrator.hatch.role_impact.lesson_generator import (
    ROLE_IMPACT_BLOCK_TYPES,
    clear_role_impact_bundle_cache,
    generate_role_impact_bundle,
)


@pytest.mark.asyncio
async def test_role_impact_bundle_heuristic(monkeypatch):
    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.role_impact.lesson_generator.openai_chat_json",
        pytest.raises(Exception),  # type: ignore
    )

    org_id = __import__("uuid").uuid4()
    clear_role_impact_bundle_cache(org_id)

    async def _fail(*_a, **_k):
        raise RuntimeError("no llm in test")

    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.role_impact.lesson_generator.openai_chat_json",
        _fail,
    )
    monkeypatch.setattr(
        "app.ai_orchestrator.hatch.role_impact.lesson_generator.build_full_generation_context",
        lambda _oid: "COMPANY: Acme Corp\nPRODUCT: Training platform",
    )

    bundle = await generate_role_impact_bundle(org_id)
    assert ROLE_IMPACT_BLOCK_TYPES.issubset(bundle.keys())
    assert bundle["read_role_understanding"]["columns"]
    assert bundle["read_role_examples"]["cards"]
    assert bundle["quiz"]["options"]
