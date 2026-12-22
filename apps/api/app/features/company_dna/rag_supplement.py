"""Optional onboarding RAG retrieval to enrich library course generation."""

from __future__ import annotations

import asyncio
import logging
from typing import Sequence, TypeVar

from app.config import settings

_ChunkT = TypeVar("_ChunkT")

logger = logging.getLogger(__name__)

_BODY_CHAR_CAP = 18_000
_SNIPPET_CHARS = 1400
_ALL_CHUNKS_FALLBACK_LIMIT = 24


def _keyword_rank_chunks(query: str, chunks: Sequence[_ChunkT], *, top_k: int) -> list[_ChunkT]:
    """Rank chunk-like rows by query term overlap (same scoring as desk_rag.keyword_rank)."""
    from app.features.open_house.desk_rag import Passage, keyword_rank

    if not chunks:
        return []
    passages = [
        Passage(getattr(c, "filename", ""), (getattr(c, "content_text", None) or "").strip(), 0.0)
        for c in chunks
    ]
    ranked = keyword_rank(query, passages, top_k=top_k)
    by_key = {
        (getattr(c, "filename", ""), (getattr(c, "content_text", None) or "").strip()): c
        for c in chunks
    }
    out: list[_ChunkT] = []
    seen: set[tuple[str, str]] = set()
    for passage in ranked:
        key = (passage.filename, passage.text.strip())
        if key in seen:
            continue
        chunk = by_key.get(key)
        if chunk is None:
            continue
        seen.add(key)
        out.append(chunk)
    if out:
        return out
    return list(chunks[: min(top_k, 3)])


def _format_hits(hits: Sequence) -> str:
    lines: list[str] = []
    for hit in hits:
        page = hit.page_no if hit.page_no is not None else "?"
        lines.append(f"[{hit.filename} p.{page}] {hit.content_text[:_SNIPPET_CHARS].strip()}")

    body = "\n\n".join(lines)
    if not body.strip():
        return ""
    return "--- RAG RETRIEVED CONTEXT (uploaded onboarding documents) ---\n" + body[:_BODY_CHAR_CAP]


async def fetch_rag_context_for_course(
    session_id: str | None,
    *,
    query: str,
    top_k: int = 8,
    organization_id=None,
) -> str:
    """
    Retrieve grounded chunks from the onboarding RAG store (pgvector) when available.

    Session ids are created client-side during team onboarding document ingest.
    """
    sid = (session_id or "").strip()
    if not sid or not getattr(settings, "ONBOARDING_RAG_ENABLED", False):
        return ""

    async def _load() -> str:
        from app.features.onboarding_rag.embeddings import embed_query
        from app.features.onboarding_rag.vector_store import all_chunks, search

        q = (query or "company product ICP objections sales training").strip()[:2000]
        embedding = await embed_query(q)
        if not any(abs(x) > 1e-9 for x in embedding):
            return ""

        hits = search(sid, embedding, top_k=top_k, organization_id=organization_id)
        if not hits:
            pool = all_chunks(
                sid,
                limit=max(top_k, _ALL_CHUNKS_FALLBACK_LIMIT),
                organization_id=organization_id,
            )
            hits = _keyword_rank_chunks(q, pool, top_k=top_k)
        return _format_hits(hits)

    try:
        return await asyncio.wait_for(_load(), timeout=12.0)
    except asyncio.TimeoutError:
        logger.warning("library course RAG supplement timed out (session=%s)", sid[:8])
        return ""
    except Exception as exc:
        logger.warning("library course RAG supplement skipped: %s", exc)
        return ""
