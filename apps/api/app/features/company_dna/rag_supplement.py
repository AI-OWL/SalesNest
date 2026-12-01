"""Optional onboarding RAG retrieval to enrich library course generation."""

from __future__ import annotations

import asyncio
import logging

from app.config import settings

logger = logging.getLogger(__name__)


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
        from app.features.onboarding_rag.vector_store import search

        q = (query or "company product ICP objections sales training").strip()[:2000]
        embedding = await embed_query(q)
        if not any(abs(x) > 1e-9 for x in embedding):
            return ""

        hits = search(sid, embedding, top_k=top_k, organization_id=organization_id)
        if not hits:
            return ""

        lines: list[str] = []
        for hit in hits:
            page = hit.page_no if hit.page_no is not None else "?"
            lines.append(f"[{hit.filename} p.{page}] {hit.content_text[:1400].strip()}")

        body = "\n\n".join(lines)
        if not body.strip():
            return ""
        return "--- RAG RETRIEVED CONTEXT (uploaded onboarding documents) ---\n" + body[:18_000]

    try:
        return await asyncio.wait_for(_load(), timeout=12.0)
    except asyncio.TimeoutError:
        logger.warning("library course RAG supplement timed out (session=%s)", sid[:8])
        return ""
    except Exception as exc:
        logger.warning("library course RAG supplement skipped: %s", exc)
        return ""
