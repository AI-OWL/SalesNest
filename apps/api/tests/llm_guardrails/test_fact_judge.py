"""LLM-as-a-Judge fact gate: faithfulness + entailment, retry, fallback."""

from __future__ import annotations

import pytest

from app.llm_guardrails.constants import FACT_CHECK_PASS_SCORE
from app.llm_guardrails.fact_judge import (
    FactCheckVerdict,
    flatten_generated,
    lexical_support_score,
    normalize_context_blocks,
    score_claims,
)
from app.llm_guardrails.openai_strict import openai_response_format
from app.llm_guardrails.shapes import FactJudgeScore
from app.llm_guardrails.verify_facts import context_from_sources, verify_or_retry


def test_judge_schema_is_strict():
    fmt = openai_response_format(FactJudgeScore, name="fact_judge_score")
    assert fmt["json_schema"]["strict"] is True
    schema = fmt["json_schema"]["schema"]
    assert "faithfulness" in schema.get("required", [])
    assert "entailment" in schema.get("required", [])


def test_lexical_overlap_detects_unsupported_tokens():
    context = "Acme sells warehouse robots to mid-market logistics teams."
    supported = "Acme sells warehouse robots to logistics teams."
    invented = "Acme just raised two billion dollars to colonize Mars."
    assert lexical_support_score(supported, context) >= 0.7
    assert lexical_support_score(invented, context) < 0.5


def test_normalize_context_blocks_from_mixed_shapes():
    blob = normalize_context_blocks(
        [
            "plain chunk about pricing",
            {"id": 2, "text": "second chunk"},
        ]
    )
    assert "[1] plain chunk about pricing" in blob
    assert "[2] second chunk" in blob


def test_flatten_extracted_field_like_objects():
    class _Field:
        def __init__(self):
            self.value = "VP Sales"
            self.confidence = 0.9

    text = flatten_generated({"icp": _Field()})
    assert "VP Sales" in text


@pytest.mark.asyncio
async def test_score_claims_skips_when_context_too_short():
    verdict = await score_claims("A claim.", ["tiny"])
    assert verdict.skipped is True
    assert verdict.passed is True


@pytest.mark.asyncio
async def test_score_claims_uses_structured_judge(monkeypatch):
    async def fake_chat_json(*_a, **_k):
        return {
            "faithfulness": 0.99,
            "entailment": 0.98,
            "unsupported_claims": [],
            "reason": "Fully supported.",
        }

    monkeypatch.setattr("app.features.hatch_ai.llm.openai_chat_json", fake_chat_json)
    context = ["Acme sells warehouse robots to mid-market logistics teams. " * 4]
    verdict = await score_claims("Acme sells warehouse robots.", context)
    assert verdict.skipped is False
    assert verdict.passed is True
    assert verdict.score >= FACT_CHECK_PASS_SCORE
    assert verdict.faithfulness == 0.99
    assert verdict.entailment == 0.98


@pytest.mark.asyncio
async def test_score_below_threshold_fails(monkeypatch):
    async def fake_chat_json(*_a, **_k):
        return {
            "faithfulness": 0.7,
            "entailment": 0.99,
            "unsupported_claims": ["raised two billion dollars"],
            "reason": "Funding claim is not in the source.",
        }

    monkeypatch.setattr("app.features.hatch_ai.llm.openai_chat_json", fake_chat_json)
    context = ["Acme sells warehouse robots to mid-market logistics teams. " * 4]
    verdict = await score_claims("Acme raised two billion dollars.", context)
    assert verdict.passed is False
    assert verdict.score == 0.7
    assert "two billion" in verdict.retry_hint().lower() or "billion" in verdict.retry_hint().lower()


@pytest.mark.asyncio
async def test_verify_retries_then_ships_on_pass(monkeypatch):
    scores = iter(
        [
            FactCheckVerdict(0.4, 0.4, 0.4, False, ["invented"], "bad"),
            FactCheckVerdict(0.99, 0.99, 0.99, True, [], "ok"),
        ]
    )

    async def fake_score(*_a, **_k):
        return next(scores)

    monkeypatch.setattr("app.llm_guardrails.verify_facts.score_claims", fake_score)

    calls: list[str] = []

    async def regen(hint: str):
        calls.append(hint)
        return {"text": "grounded rewrite"}

    out = await verify_or_retry(
        {"text": "hallucinated"},
        context_blocks=["enough context " * 20],
        regenerate=regen,
        fallback={"text": "fallback"},
        label="unit",
    )
    assert out == {"text": "grounded rewrite"}
    assert len(calls) == 1
    assert "FACT CHECK FAILED" in calls[0]


@pytest.mark.asyncio
async def test_verify_falls_back_when_retry_still_fails(monkeypatch):
    async def fake_score(*_a, **_k):
        return FactCheckVerdict(0.5, 0.5, 0.5, False, ["nope"], "still bad")

    monkeypatch.setattr("app.llm_guardrails.verify_facts.score_claims", fake_score)

    async def regen(_hint: str):
        return {"text": "still invented"}

    out = await verify_or_retry(
        {"text": "hallucinated"},
        context_blocks=["enough context " * 20],
        regenerate=regen,
        fallback={"text": "safe fallback"},
        label="unit",
    )
    assert out == {"text": "safe fallback"}


def test_context_from_sources_drops_empty():
    assert context_from_sources("", None, "  dna  ") == ["dna"]
