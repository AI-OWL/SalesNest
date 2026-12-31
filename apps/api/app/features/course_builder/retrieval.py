"""Hybrid reciprocal-rank retrieval over course document chunks."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Sequence
from uuid import UUID

from sqlalchemy import text

from app.core.database import get_db_session

from .embeddings import embed_query_sync, to_pgvector_literal
from .guardrails import rrf_fuse

logger = logging.getLogger(__name__)


def _row_to_chunk(row: Any) -> Dict[str, Any]:
    meta = row.metadata_json if isinstance(getattr(row, "metadata_json", None), dict) else {}
    return {
        "chunk_id": str(row.id),
        "source_id": str(row.source_id),
        "content": row.content,
        "source_title": meta.get("source_title") or "",
        "locator": meta.get("locator") or meta.get("section") or "",
        "metadata": meta,
    }


def retrieve_hybrid(
    *,
    organization_id: UUID,
    course_draft_id: UUID,
    query: str,
    grounding_mode: str = "hybrid",
    recency: str = "evergreen",
    limit: int = 8,
) -> List[Dict[str, Any]]:
    if grounding_mode == "open_web":
        # Open web still uses any indexed org sources as a prior, then relies on URL ingest.
        pass
    vector = embed_query_sync(query)
    literal = to_pgvector_literal(vector)
    with get_db_session() as db:
        vector_rows = db.execute(
            text(
                """
                SELECT c.id, c.source_id, c.content, c.metadata_json
                FROM document_chunks c
                JOIN course_sources s ON s.id = c.source_id
                WHERE c.organization_id = :org
                  AND c.course_draft_id = :draft
                  AND s.ingestion_status = 'ready'
                  AND c.embedding IS NOT NULL
                ORDER BY c.embedding <=> CAST(:q AS vector)
                LIMIT :lim
                """
            ),
            {
                "org": str(organization_id),
                "draft": str(course_draft_id),
                "q": literal,
                "lim": limit * 2,
            },
        ).fetchall()
        fts_rows = db.execute(
            text(
                """
                SELECT c.id, c.source_id, c.content, c.metadata_json
                FROM document_chunks c
                JOIN course_sources s ON s.id = c.source_id
                WHERE c.organization_id = :org
                  AND c.course_draft_id = :draft
                  AND s.ingestion_status = 'ready'
                  AND c.search_tsv @@ plainto_tsquery('english', :q)
                ORDER BY ts_rank(c.search_tsv, plainto_tsquery('english', :q)) DESC
                LIMIT :lim
                """
            ),
            {
                "org": str(organization_id),
                "draft": str(course_draft_id),
                "q": query[:300] or "training",
                "lim": limit * 2,
            },
        ).fetchall()

    by_id = {str(row.id): row for row in list(vector_rows) + list(fts_rows)}
    fused_ids = rrf_fuse([[str(row.id) for row in vector_rows], [str(row.id) for row in fts_rows]])
    chunks = [_row_to_chunk(by_id[item_id]) for item_id in fused_ids if item_id in by_id]
    if recency == "current_year":
        chunks.sort(
            key=lambda item: 0 if "2026" in (item.get("content") or "") else 1,
        )
    return chunks[:limit]


def retrieve_or_scan(
    *,
    organization_id: UUID,
    course_draft_id: UUID,
    query: str,
    grounding_mode: str,
    recency: str,
    limit: int = 8,
) -> List[Dict[str, Any]]:
    try:
        hits = retrieve_hybrid(
            organization_id=organization_id,
            course_draft_id=course_draft_id,
            query=query,
            grounding_mode=grounding_mode,
            recency=recency,
            limit=limit,
        )
        if hits:
            return hits
    except Exception as exc:
        logger.warning("hybrid retrieval failed, scanning chunks: %s", exc)
    with get_db_session() as db:
        rows = db.execute(
            text(
                """
                SELECT c.id, c.source_id, c.content, c.metadata_json
                FROM document_chunks c
                WHERE c.organization_id = :org AND c.course_draft_id = :draft
                ORDER BY c.chunk_index ASC
                LIMIT :lim
                """
            ),
            {"org": str(organization_id), "draft": str(course_draft_id), "lim": limit},
        ).fetchall()
    return [_row_to_chunk(row) for row in rows]


def chunks_for_ids(organization_id: UUID, chunk_ids: Sequence[str]) -> List[Dict[str, Any]]:
    if not chunk_ids:
        return []
    with get_db_session() as db:
        rows = db.execute(
            text(
                """
                SELECT id, source_id, content, metadata_json
                FROM document_chunks
                WHERE organization_id = :org AND id = ANY(CAST(:ids AS uuid[]))
                """
            ),
            {"org": str(organization_id), "ids": list(chunk_ids)},
        ).fetchall()
    return [_row_to_chunk(row) for row in rows]
