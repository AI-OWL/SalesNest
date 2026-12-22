"""Tests for library course RAG supplement retrieval."""

from __future__ import annotations

import pytest

from app.features.company_dna import rag_supplement
from app.features.onboarding_rag.vector_store import RetrievedChunk


@pytest.mark.asyncio
async def test_fetch_rag_context_finds_org_bound_session_when_organization_id_passed(monkeypatch):
    monkeypatch.setattr(rag_supplement.settings, "ONBOARDING_RAG_ENABLED", True)
    org_id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
    bound_hit = RetrievedChunk(
        0, 1, None, "document", "dna.pdf", "Org-bound onboarding playbook", 0.0
    )

    async def fake_embed_query(text):
        return [0.1, 0.2, 0.3]

    def fake_search(sid, embedding, top_k, *, organization_id=None):
        assert sid == "sess-bound"
        assert organization_id == org_id
        return [bound_hit]

    def fail_all_chunks(*args, **kwargs):
        raise AssertionError("all_chunks should not run when search succeeds")

    monkeypatch.setattr("app.features.onboarding_rag.embeddings.embed_query", fake_embed_query)
    monkeypatch.setattr("app.features.onboarding_rag.vector_store.search", fake_search)
    monkeypatch.setattr("app.features.onboarding_rag.vector_store.all_chunks", fail_all_chunks)

    block = await rag_supplement.fetch_rag_context_for_course(
        "sess-bound",
        query="playbook",
        organization_id=org_id,
    )
    assert "Org-bound onboarding playbook" in block


@pytest.mark.asyncio
async def test_fetch_rag_context_fallback_keyword_ranks_relevant_chunk(monkeypatch):
    monkeypatch.setattr(rag_supplement.settings, "ONBOARDING_RAG_ENABLED", True)

    pool = [
        RetrievedChunk(0, 1, None, "document", "history.pdf", "Company founding story", 0.0),
        RetrievedChunk(
            1,
            2,
            None,
            "document",
            "pricing.pdf",
            "Annual pricing is $99 per seat for enterprise",
            0.0,
        ),
    ]

    async def fake_embed_query(text):
        return [0.1, 0.2, 0.3]

    def fake_search(sid, embedding, top_k, *, organization_id=None):
        return []

    def fake_all_chunks(sid, limit=80, *, organization_id=None):
        return pool

    monkeypatch.setattr("app.features.onboarding_rag.embeddings.embed_query", fake_embed_query)
    monkeypatch.setattr("app.features.onboarding_rag.vector_store.search", fake_search)
    monkeypatch.setattr("app.features.onboarding_rag.vector_store.all_chunks", fake_all_chunks)

    block = await rag_supplement.fetch_rag_context_for_course(
        "sess-abc",
        query="pricing per seat enterprise",
        top_k=1,
    )
    assert "pricing.pdf" in block
    assert "$99 per seat" in block
    assert "founding story" not in block


def test_keyword_rank_chunks_prefers_query_overlap():
    chunks = [
        RetrievedChunk(0, 1, None, "document", "a.pdf", "Generic company overview", 0.0),
        RetrievedChunk(
            1, 2, None, "document", "b.pdf", "Objections and pricing model details", 0.0
        ),
    ]
    ranked = rag_supplement._keyword_rank_chunks("pricing objections", chunks, top_k=1)
    assert len(ranked) == 1
    assert "pricing" in ranked[0].content_text.lower()


def test_format_hits_respects_character_cap():
    long_text = "x" * 25_000
    hits = [
        RetrievedChunk(0, 1, None, "document", "big.pdf", long_text, 0.0),
    ]
    block = rag_supplement._format_hits(hits)
    assert block.startswith("--- RAG RETRIEVED CONTEXT")
    assert (
        len(block)
        <= len("--- RAG RETRIEVED CONTEXT (uploaded onboarding documents) ---\n") + 18_000
    )
