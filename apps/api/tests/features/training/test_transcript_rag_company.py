"""Tests for org-scoped company document retrieval in transcript RAG."""

from __future__ import annotations

from contextlib import contextmanager
from unittest.mock import MagicMock

import pytest

from app.features.training import transcript_rag


@contextmanager
def _fake_db_session(vector_rows, fallback_rows):
    db = MagicMock()

    def execute(stmt, params=None):
        result = MagicMock()
        sql = str(stmt)
        if "embedding <=>" in sql:
            result.mappings.return_value.all.return_value = vector_rows
        elif "ORDER BY chunk_index" in sql:
            result.mappings.return_value.all.return_value = fallback_rows
        else:
            result.mappings.return_value.all.return_value = []
        return result

    db.execute.side_effect = execute
    yield db


@pytest.mark.asyncio
async def test_company_passages_fallback_keyword_ranks_pricing_chunk(monkeypatch):
    org_id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"

    async def fake_embed_query(text):
        return [0.5, 0.5, 0.5]

    monkeypatch.setattr(
        "app.features.onboarding_rag.embeddings.embed_query", fake_embed_query
    )

    fallback_rows = [
        {"content_text": "We were founded in 2010 and grew quickly."},
        {"content_text": "Enterprise pricing starts at $120 per seat annually."},
    ]

    @contextmanager
    def fake_get_db_session():
        with _fake_db_session([], fallback_rows) as db:
            yield db

    monkeypatch.setattr("app.core.database.get_db_session", fake_get_db_session)

    passages = await transcript_rag._company_passages(org_id)
    assert len(passages) <= 3
    assert any("pricing" in p.lower() for p in passages)
    assert passages[0].lower().find("pricing") >= 0 or any(
        "120" in p for p in passages[:1]
    )