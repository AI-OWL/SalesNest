"""
pgvector-backed chunk storage + cosine similarity retrieval.

Scoped by session_id and a dedicated vector_namespace (`session:{id}` or `org:{uuid}`)
so retrieval cannot cross tenant corpora.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import List, Optional, Sequence
from uuid import UUID

from sqlalchemy import text

from app.core.database import get_db_session
from app.enterprise.tenant import session_namespace, vector_namespaces_for

from .chunking import Chunk
from .embeddings import to_pgvector_literal

logger = logging.getLogger(__name__)


@dataclass
class RetrievedChunk:
    chunk_index: int
    page_no: Optional[int]
    section: Optional[str]
    source_type: str
    filename: str
    content_text: str
    distance: float


_INSERT_SQL = text(
    """
    INSERT INTO onboarding_rag_chunks
        (session_id, document_id, chunk_index, page_no, section, source_type,
         filename, content_text, content_hash, embedding, organization_id, vector_namespace)
    VALUES
        (:session_id, :document_id, :chunk_index, :page_no, :section, :source_type,
         :filename, :content_text, :content_hash, CAST(:embedding AS vector),
         CAST(:organization_id AS uuid), :vector_namespace)
    """
)

_INSERT_LEGACY_SQL = text(
    """
    INSERT INTO onboarding_rag_chunks
        (session_id, document_id, chunk_index, page_no, section, source_type,
         filename, content_text, content_hash, embedding)
    VALUES
        (:session_id, :document_id, :chunk_index, :page_no, :section, :source_type,
         :filename, :content_text, :content_hash, CAST(:embedding AS vector))
    """
)

_INSERT_TEXT_ONLY_SQL = text(
    """
    INSERT INTO onboarding_rag_chunks
        (session_id, document_id, chunk_index, page_no, section, source_type,
         filename, content_text, content_hash, embedding, organization_id, vector_namespace)
    VALUES
        (:session_id, :document_id, :chunk_index, :page_no, :section, :source_type,
         :filename, :content_text, :content_hash, NULL,
         CAST(:organization_id AS uuid), :vector_namespace)
    """
)

_INSERT_TEXT_ONLY_LEGACY_SQL = text(
    """
    INSERT INTO onboarding_rag_chunks
        (session_id, document_id, chunk_index, page_no, section, source_type,
         filename, content_text, content_hash, embedding)
    VALUES
        (:session_id, :document_id, :chunk_index, :page_no, :section, :source_type,
         :filename, :content_text, :content_hash, NULL)
    """
)

_SEARCH_SQL = text(
    """
    SELECT chunk_index, page_no, section, source_type, filename, content_text,
           (embedding <=> CAST(:q AS vector)) AS distance
    FROM onboarding_rag_chunks
    WHERE session_id = :session_id
      AND embedding IS NOT NULL
      AND vector_namespace IN (:ns_a, :ns_b)
      AND (
        CAST(:organization_id AS uuid) IS NULL
        OR organization_id IS NULL
        OR organization_id = CAST(:organization_id AS uuid)
      )
    ORDER BY embedding <=> CAST(:q AS vector)
    LIMIT :top_k
    """
)

_SEARCH_LEGACY_SQL = text(
    """
    SELECT chunk_index, page_no, section, source_type, filename, content_text,
           (embedding <=> CAST(:q AS vector)) AS distance
    FROM onboarding_rag_chunks
    WHERE session_id = :session_id AND embedding IS NOT NULL
    ORDER BY embedding <=> CAST(:q AS vector)
    LIMIT :top_k
    """
)

_ALL_SQL = text(
    """
    SELECT chunk_index, page_no, section, source_type, filename, content_text
    FROM onboarding_rag_chunks
    WHERE session_id = :session_id
      AND vector_namespace IN (:ns_a, :ns_b)
      AND (
        CAST(:organization_id AS uuid) IS NULL
        OR organization_id IS NULL
        OR organization_id = CAST(:organization_id AS uuid)
      )
    ORDER BY chunk_index ASC
    LIMIT :limit
    """
)

_ALL_LEGACY_SQL = text(
    """
    SELECT chunk_index, page_no, section, source_type, filename, content_text
    FROM onboarding_rag_chunks
    WHERE session_id = :session_id
    ORDER BY chunk_index ASC
    LIMIT :limit
    """
)


def _ns_pair(session_id: str, organization_id: UUID | str | None) -> tuple[str, str]:
    names = vector_namespaces_for(session_id, organization_id)
    if not names:
        fallback = session_namespace(session_id)
        return fallback, fallback
    if len(names) == 1:
        return names[0], names[0]
    return names[0], names[1]


def _row_payload(
    session_id: str,
    document_id: str,
    chunk: Chunk,
    embedding: Optional[str],
    organization_id: UUID | str | None,
) -> dict:
    oid = str(organization_id) if organization_id else None
    ns = (
        session_namespace(session_id)
        if not organization_id
        else vector_namespaces_for(session_id, organization_id)[0]
    )
    return {
        "session_id": session_id,
        "document_id": document_id,
        "chunk_index": chunk.chunk_index,
        "page_no": chunk.page_no,
        "section": chunk.section,
        "source_type": chunk.source_type,
        "filename": chunk.filename,
        "content_text": chunk.content_text,
        "content_hash": chunk.content_hash,
        "embedding": embedding,
        "organization_id": oid,
        "vector_namespace": ns,
    }


def store_chunks(
    session_id: str,
    document_id: str,
    chunks: Sequence[Chunk],
    embeddings: Sequence[Sequence[float]],
    *,
    organization_id: UUID | str | None = None,
) -> int:
    """Persist chunks + embeddings. Returns the number of rows written."""
    if not chunks:
        return 0
    if len(chunks) != len(embeddings):
        raise ValueError("chunks and embeddings length mismatch")

    rows = [
        _row_payload(session_id, document_id, chunk, to_pgvector_literal(emb), organization_id)
        for chunk, emb in zip(chunks, embeddings)
    ]
    _insert_rows(rows, namespaced=_INSERT_SQL, legacy=_INSERT_LEGACY_SQL)
    return len(rows)


def store_chunks_text_only(
    session_id: str,
    document_id: str,
    chunks: Sequence[Chunk],
    *,
    organization_id: UUID | str | None = None,
) -> int:
    """Persist chunks without embeddings (small tier — retrieved as a whole, not by ANN)."""
    if not chunks:
        return 0
    rows = [_row_payload(session_id, document_id, c, None, organization_id) for c in chunks]
    _insert_rows(rows, namespaced=_INSERT_TEXT_ONLY_SQL, legacy=_INSERT_TEXT_ONLY_LEGACY_SQL)
    return len(rows)


def _insert_rows(rows: list[dict], *, namespaced, legacy) -> None:
    with get_db_session() as db:
        try:
            nested = db.begin_nested()
            db.execute(namespaced, rows)
            nested.commit()
        except Exception:
            nested.rollback()
            logger.info(
                "vector store falling back to session-only insert (namespace columns missing)"
            )
            db.execute(legacy, rows)


def search(
    session_id: str,
    query_embedding: Sequence[float],
    top_k: int,
    *,
    organization_id: UUID | str | None = None,
) -> List[RetrievedChunk]:
    """Return the top_k nearest chunks (cosine distance) for a tenant namespace."""
    q = to_pgvector_literal(query_embedding)
    ns_a, ns_b = _ns_pair(session_id, organization_id)
    params = {
        "session_id": session_id,
        "q": q,
        "top_k": int(top_k),
        "ns_a": ns_a,
        "ns_b": ns_b,
        "organization_id": str(organization_id) if organization_id else None,
    }
    with get_db_session() as db:
        try:
            nested = db.begin_nested()
            rows = db.execute(_SEARCH_SQL, params).mappings().all()
            nested.commit()
        except Exception:
            nested.rollback()
            rows = (
                db.execute(
                    _SEARCH_LEGACY_SQL,
                    {"session_id": session_id, "q": q, "top_k": int(top_k)},
                )
                .mappings()
                .all()
            )
    return [_to_retrieved(r) for r in rows]


def all_chunks(
    session_id: str,
    limit: int = 2000,
    *,
    organization_id: UUID | str | None = None,
) -> List[RetrievedChunk]:
    """Return up to `limit` chunks for a session (used for the small tier / no-retrieval path)."""
    ns_a, ns_b = _ns_pair(session_id, organization_id)
    params = {
        "session_id": session_id,
        "limit": int(limit),
        "ns_a": ns_a,
        "ns_b": ns_b,
        "organization_id": str(organization_id) if organization_id else None,
    }
    with get_db_session() as db:
        try:
            nested = db.begin_nested()
            rows = db.execute(_ALL_SQL, params).mappings().all()
            nested.commit()
        except Exception:
            nested.rollback()
            rows = (
                db.execute(_ALL_LEGACY_SQL, {"session_id": session_id, "limit": int(limit)})
                .mappings()
                .all()
            )
    return [_to_retrieved(r, distance=0.0) for r in rows]


def delete_session(session_id: str) -> None:
    """Remove all chunks for a session (documents/jobs cascade separately)."""
    with get_db_session() as db:
        db.execute(
            text("DELETE FROM onboarding_rag_chunks WHERE session_id = :sid"),
            {"sid": session_id},
        )


def _to_retrieved(r, distance: Optional[float] = None) -> RetrievedChunk:
    return RetrievedChunk(
        chunk_index=r["chunk_index"],
        page_no=r["page_no"],
        section=r["section"],
        source_type=r["source_type"],
        filename=r["filename"],
        content_text=r["content_text"],
        distance=float(r["distance"] if distance is None else distance),
    )
