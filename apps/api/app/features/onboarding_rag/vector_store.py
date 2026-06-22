"""
pgvector-backed chunk storage + cosine similarity retrieval, scoped per session.

Embeddings are passed as pgvector text literals (cast in SQL) so no extra Python
adapter is required beyond psycopg2.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import List, Optional, Sequence

from sqlalchemy import text

from app.core.database import get_db_session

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
         filename, content_text, content_hash, embedding)
    VALUES
        (:session_id, :document_id, :chunk_index, :page_no, :section, :source_type,
         :filename, :content_text, :content_hash, CAST(:embedding AS vector))
    """
)


def store_chunks(
    session_id: str,
    document_id: str,
    chunks: Sequence[Chunk],
    embeddings: Sequence[Sequence[float]],
) -> int:
    """Persist chunks + embeddings. Returns the number of rows written."""
    if not chunks:
        return 0
    if len(chunks) != len(embeddings):
        raise ValueError("chunks and embeddings length mismatch")

    rows = []
    for chunk, emb in zip(chunks, embeddings):
        rows.append(
            {
                "session_id": session_id,
                "document_id": document_id,
                "chunk_index": chunk.chunk_index,
                "page_no": chunk.page_no,
                "section": chunk.section,
                "source_type": chunk.source_type,
                "filename": chunk.filename,
                "content_text": chunk.content_text,
                "content_hash": chunk.content_hash,
                "embedding": to_pgvector_literal(emb),
            }
        )

    with get_db_session() as db:
        db.execute(_INSERT_SQL, rows)
    return len(rows)


_INSERT_TEXT_ONLY_SQL = text(
    """
    INSERT INTO onboarding_rag_chunks
        (session_id, document_id, chunk_index, page_no, section, source_type,
         filename, content_text, content_hash, embedding)
    VALUES
        (:session_id, :document_id, :chunk_index, :page_no, :section, :source_type,
         :filename, :content_text, :content_hash, NULL)
    """
)


def store_chunks_text_only(session_id: str, document_id: str, chunks: Sequence[Chunk]) -> int:
    """Persist chunks without embeddings (small tier — retrieved as a whole, not by ANN)."""
    if not chunks:
        return 0
    rows = [
        {
            "session_id": session_id,
            "document_id": document_id,
            "chunk_index": c.chunk_index,
            "page_no": c.page_no,
            "section": c.section,
            "source_type": c.source_type,
            "filename": c.filename,
            "content_text": c.content_text,
            "content_hash": c.content_hash,
        }
        for c in chunks
    ]
    with get_db_session() as db:
        db.execute(_INSERT_TEXT_ONLY_SQL, rows)
    return len(rows)


_SEARCH_SQL = text(
    """
    SELECT chunk_index, page_no, section, source_type, filename, content_text,
           (embedding <=> CAST(:q AS vector)) AS distance
    FROM onboarding_rag_chunks
    WHERE session_id = :session_id AND embedding IS NOT NULL
    ORDER BY embedding <=> CAST(:q AS vector)
    LIMIT :top_k
    """
)


def search(session_id: str, query_embedding: Sequence[float], top_k: int) -> List[RetrievedChunk]:
    """Return the top_k nearest chunks (cosine distance) for a session."""
    q = to_pgvector_literal(query_embedding)
    with get_db_session() as db:
        result = db.execute(_SEARCH_SQL, {"session_id": session_id, "q": q, "top_k": int(top_k)})
        rows = result.mappings().all()

    return [
        RetrievedChunk(
            chunk_index=r["chunk_index"],
            page_no=r["page_no"],
            section=r["section"],
            source_type=r["source_type"],
            filename=r["filename"],
            content_text=r["content_text"],
            distance=float(r["distance"]),
        )
        for r in rows
    ]


_ALL_SQL = text(
    """
    SELECT chunk_index, page_no, section, source_type, filename, content_text
    FROM onboarding_rag_chunks
    WHERE session_id = :session_id
    ORDER BY chunk_index ASC
    LIMIT :limit
    """
)


def all_chunks(session_id: str, limit: int = 80) -> List[RetrievedChunk]:
    """Return up to `limit` chunks for a session (used for the small tier / no-retrieval path)."""
    with get_db_session() as db:
        rows = (
            db.execute(_ALL_SQL, {"session_id": session_id, "limit": int(limit)}).mappings().all()
        )
    return [
        RetrievedChunk(
            chunk_index=r["chunk_index"],
            page_no=r["page_no"],
            section=r["section"],
            source_type=r["source_type"],
            filename=r["filename"],
            content_text=r["content_text"],
            distance=0.0,
        )
        for r in rows
    ]


def delete_session(session_id: str) -> None:
    """Remove all chunks for a session (documents/jobs cascade separately)."""
    with get_db_session() as db:
        db.execute(
            text("DELETE FROM onboarding_rag_chunks WHERE session_id = :sid"),
            {"sid": session_id},
        )
