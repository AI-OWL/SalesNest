"""Index an uploaded call into the RAG store and retrieve it for scoring.

The transcript is chunked and embedded with the same pipeline as company documents.
Scoring then reads retrieved passages plus the ordered windows, so a long call is
not collapsed into a single truncated prompt.
"""

from __future__ import annotations

import logging
from typing import Optional

logger = logging.getLogger(__name__)

CALL_FILENAME = "call-transcript.txt"
_COMPANY_DOC_QUERY = (
    "sales talk track product value objections pricing discovery questions"
)
_COMPANY_FALLBACK_POOL = 24
_QUERIES = (
    "What happened on this sales call from the opening through the close",
    "Objections hesitations and concerns the customer raised and how the rep answered",
    "Exact lines the sales rep said that should have been said differently",
    "Discovery questions and moments the rep talked over the customer",
)


def rag_session_id(training_session_id: str) -> str:
    return f"call:{training_session_id}"


async def index_call_transcript(
    training_session_id: str,
    transcript_text: str,
    *,
    organization_id: Optional[str] = None,
) -> int:
    """Store transcript chunks for this call. Returns the number of chunks written."""
    text = (transcript_text or "").strip()
    if len(text) < 40:
        return 0
    session_key = rag_session_id(training_session_id)
    try:
        from app.features.onboarding_rag.chunking import chunk_document
        from app.features.onboarding_rag.embeddings import EmbeddingError, embed_texts
        from app.features.onboarding_rag.extraction import text_to_document
        from app.features.onboarding_rag.store import add_document, create_job, update_job
        from app.features.onboarding_rag.vector_store import (
            all_chunks,
            store_chunks,
            store_chunks_text_only,
        )
    except Exception:
        logger.exception("transcript_rag.import_failed session_id=%s", training_session_id)
        return 0

    try:
        existing = all_chunks(session_key, limit=1, organization_id=organization_id)
        if existing:
            return len(existing)
    except Exception:
        logger.info("transcript_rag.lookup_skipped session_id=%s", training_session_id)

    document = text_to_document(CALL_FILENAME, text, "document")
    chunks = chunk_document(document)
    if not chunks:
        return 0
    try:
        job_id = create_job(session_key)
        update_job(job_id, status="indexing", tier="call", progress=30)
        document_id = add_document(
            session_key,
            job_id,
            filename=CALL_FILENAME,
            source_type="document",
            num_pages=document.num_pages or 1,
            char_count=len(text),
            extraction_backend="text",
            metadata={"training_session_id": training_session_id},
        )
        try:
            vectors = await embed_texts([chunk.content_text for chunk in chunks])
            written = store_chunks(
                session_key,
                document_id,
                chunks,
                vectors,
                organization_id=organization_id,
            )
        except EmbeddingError:
            logger.warning("transcript_rag.embed_failed session_id=%s", training_session_id)
            written = store_chunks_text_only(
                session_key,
                document_id,
                chunks,
                organization_id=organization_id,
            )
        update_job(job_id, status="completed", progress=100, stats={"chunks": written})
        return written
    except Exception:
        logger.exception("transcript_rag.index_failed session_id=%s", training_session_id)
        return 0


async def retrieve_call_context(
    training_session_id: str,
    *,
    organization_id: Optional[str] = None,
) -> str:
    """Ordered transcript windows plus the passages most relevant to the review."""
    session_key = rag_session_id(training_session_id)
    try:
        from app.features.onboarding_rag.embeddings import embed_query
        from app.features.onboarding_rag.vector_store import all_chunks, search
    except Exception:
        logger.exception("transcript_rag.retrieve_import_failed")
        return ""

    ordered_parts: list[str] = []
    try:
        for chunk in all_chunks(session_key, limit=80, organization_id=organization_id):
            body = (chunk.content_text or "").strip()
            if body:
                ordered_parts.append(body)
    except Exception:
        logger.info("transcript_rag.ordered_read_failed session_id=%s", training_session_id)

    retrieved: list[str] = []
    seen: set[str] = set()
    try:
        for query in _QUERIES:
            vector = await embed_query(query)
            for hit in search(session_key, vector, top_k=4, organization_id=organization_id):
                body = (hit.content_text or "").strip()
                if not body or body in seen:
                    continue
                seen.add(body)
                retrieved.append(body)
    except Exception:
        logger.info("transcript_rag.search_failed session_id=%s", training_session_id)

    company = await _company_passages(organization_id)
    if not ordered_parts and not retrieved and not company:
        return ""

    blocks: list[str] = []
    if ordered_parts:
        blocks.append(
            "Transcript windows, in call order. These are the source of truth. "
            "Quote only words that appear here.\n\n"
            + "\n\n".join(f"[{index}] {part}" for index, part in enumerate(ordered_parts, start=1))
        )
    if retrieved:
        blocks.append(
            "Passages retrieved for this review. Use them for objections and for lines "
            "the rep should have spoken.\n\n" + "\n\n".join(retrieved)
        )
    if company:
        blocks.append(
            "Company material retrieved from the organization library. "
            "Use it only to ground what the rep should have said. Do not invent product facts beyond it.\n\n"
            + "\n\n".join(company)
        )
    return "\n\n".join(blocks)


async def _company_passages(organization_id: Optional[str]) -> list[str]:
    if not organization_id:
        return []
    try:
        from sqlalchemy import text

        from app.core.database import get_db_session
        from app.enterprise.tenant import org_namespace
        from app.features.onboarding_rag.embeddings import embed_query
        from app.features.onboarding_rag.vector_store import to_pgvector_literal
    except Exception:
        return []

    try:
        vector = await embed_query(_COMPANY_DOC_QUERY)
    except Exception:
        return []

    sql = text(
        """
        SELECT content_text
        FROM onboarding_rag_chunks
        WHERE organization_id = CAST(:organization_id AS uuid)
          AND vector_namespace = :ns
          AND embedding IS NOT NULL
          AND filename <> :filename
        ORDER BY embedding <=> CAST(:q AS vector)
        LIMIT 3
        """
    )
    ns = org_namespace(organization_id)
    params = {
        "organization_id": organization_id,
        "ns": ns,
        "filename": CALL_FILENAME,
        "q": to_pgvector_literal(vector),
    }
    fallback_sql = text(
        """
        SELECT content_text
        FROM onboarding_rag_chunks
        WHERE organization_id = CAST(:organization_id AS uuid)
          AND vector_namespace = :ns
          AND filename <> :filename
        ORDER BY chunk_index ASC
        LIMIT :pool_limit
        """
    )
    try:
        with get_db_session() as db:
            rows = db.execute(sql, params).mappings().all()
            if not rows:
                pool = (
                    db.execute(
                        fallback_sql,
                        {
                            "organization_id": organization_id,
                            "ns": ns,
                            "filename": CALL_FILENAME,
                            "pool_limit": _COMPANY_FALLBACK_POOL,
                        },
                    )
                    .mappings()
                    .all()
                )
                if pool:
                    from app.features.open_house.desk_rag import Passage, keyword_rank

                    passages_in = [
                        Passage("", str(row.get("content_text") or "").strip(), 0.0)
                        for row in pool
                    ]
                    ranked = keyword_rank(_COMPANY_DOC_QUERY, passages_in, top_k=3)
                    return [p.text[:1200] for p in ranked if p.text.strip()]
                return []
    except Exception:
        logger.info("transcript_rag.company_search_skipped org=%s", organization_id)
        return []
    passages: list[str] = []
    for row in rows:
        body = str(row.get("content_text") or "").strip()
        if body:
            passages.append(body[:1200])
    return passages
