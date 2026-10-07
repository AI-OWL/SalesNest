"""Practice desk file memory: files a rep adds are chunked, embedded, and retrieved per turn.

Files belong to one rep and one scope: a chat, or a library (folder) that its chats share.
The scope key embeds the user id, so one rep can never retrieve another rep's passages.
Research only ever sees the passages retrieved here, never the whole file.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Iterable, Literal, Optional, Sequence
from uuid import UUID

logger = logging.getLogger(__name__)

ScopeKind = Literal["chat", "library"]

MAX_FILE_CHARS = 300_000
RETRIEVED_CHAR_BUDGET = 10_000
_TOP_K = 8
_SCOPE_ID_RE = re.compile(r"^[A-Za-z0-9-]{1,64}$")
_WORD_RE = re.compile(r"[a-z0-9$][a-z0-9$.,%-]*")
_STOP = frozenset(
    "a an and are as at be by for from has have i in is it its me my of on or our that the this to was we what "
    "with you your can do does how about tell give show".split()
)


class DeskFileError(ValueError):
    """The request named a bad scope or a file that could not be indexed."""


@dataclass
class Passage:
    filename: str
    text: str
    score: float


def scope_key(user_id: UUID | str, kind: str, scope_id: str) -> str:
    if kind not in ("chat", "library"):
        raise DeskFileError("Files belong to a chat or a library.")
    if not _SCOPE_ID_RE.match(scope_id or ""):
        raise DeskFileError("That chat or library id is not valid.")
    return f"desk:{user_id}:{kind}:{scope_id}"


def _terms(text: str) -> list[str]:
    return [
        word.strip(".,") for word in _WORD_RE.findall((text or "").lower()) if word not in _STOP
    ]


def keyword_rank(query: str, passages: Sequence[Passage], top_k: int = _TOP_K) -> list[Passage]:
    """Fallback ranking when no embeddings exist: term overlap, ties keep document order."""
    terms = set(_terms(query))
    if not terms:
        return list(passages[:top_k])
    scored = []
    for index, passage in enumerate(passages):
        words = _terms(passage.text)
        if not words:
            continue
        hits = sum(1 for word in words if word in terms)
        coverage = len(terms.intersection(words)) / len(terms)
        scored.append((coverage * 4 + hits / len(words), -index, passage))
    scored.sort(key=lambda row: (row[0], row[1]), reverse=True)
    best = [row[2] for row in scored if row[0] > 0][:top_k]
    return best or list(passages[: min(top_k, 3)])


def format_passages(
    passages: Iterable[Passage], budget: int = RETRIEVED_CHAR_BUDGET
) -> tuple[str, list[str]]:
    """Join passages under a char budget. Returns the block and the file names that contributed."""
    blocks: list[str] = []
    files: list[str] = []
    seen: set[str] = set()
    used = 0
    for passage in passages:
        body = passage.text.strip()
        if not body or body in seen:
            continue
        piece = f"[{passage.filename}]\n{body}"
        if used + len(piece) > budget:
            room = budget - used
            if room < 200:
                break
            piece = piece[:room]
        seen.add(body)
        blocks.append(piece)
        used += len(piece)
        if passage.filename not in files:
            files.append(passage.filename)
    return "\n\n".join(blocks), files


async def index_file(
    user_id: UUID | str,
    organization_id: Optional[UUID | str],
    kind: str,
    scope_id: str,
    filename: str,
    text: str,
) -> dict:
    """Chunk and embed one file into the scope. Falls back to keyword search if embeddings fail."""
    from app.features.onboarding_rag.chunking import chunk_document
    from app.features.onboarding_rag.embeddings import EmbeddingError, embed_texts
    from app.features.onboarding_rag.extraction import text_to_document
    from app.features.onboarding_rag.store import add_document, create_job, update_job
    from app.features.onboarding_rag.vector_store import store_chunks, store_chunks_text_only

    key = scope_key(user_id, kind, scope_id)
    body = (text or "").strip()[:MAX_FILE_CHARS]
    if not body:
        raise DeskFileError("That file has no readable text.")
    document = text_to_document(filename, body, "document")
    chunks = chunk_document(document)
    if not chunks:
        raise DeskFileError("That file has no readable text.")
    job_id = create_job(key)
    update_job(job_id, status="indexing", tier="desk", progress=30)
    document_id = add_document(
        key,
        job_id,
        filename=filename,
        source_type="document",
        num_pages=document.num_pages or 1,
        char_count=len(body),
        extraction_backend="text",
        metadata={"scope_kind": kind, "scope_id": scope_id},
    )
    searchable = True
    try:
        vectors = await embed_texts([chunk.content_text for chunk in chunks])
        written = store_chunks(key, document_id, chunks, vectors, organization_id=organization_id)
    except EmbeddingError:
        logger.warning("desk_rag.embed_failed scope=%s file=%s", key, filename)
        written = store_chunks_text_only(key, document_id, chunks, organization_id=organization_id)
        searchable = False
    update_job(job_id, status="completed", progress=100, stats={"chunks": written})
    return {
        "id": document_id,
        "file_name": filename,
        "chars": len(body),
        "chunks": written,
        "status": "ready" if searchable else "keyword_only",
    }


def list_files(user_id: UUID | str, kind: str, scope_id: str) -> list[dict]:
    from app.features.onboarding_rag.store import list_documents

    return [
        {"id": row["id"], "file_name": row["filename"], "chars": row["char_count"]}
        for row in list_documents(scope_key(user_id, kind, scope_id))
    ]


def delete_file(user_id: UUID | str, kind: str, scope_id: str, document_id: str) -> bool:
    from sqlalchemy import text

    from app.core.database import get_db_session

    key = scope_key(user_id, kind, scope_id)
    with get_db_session() as db:
        db.execute(
            text(
                "DELETE FROM onboarding_rag_chunks WHERE session_id = :sid AND document_id = CAST(:doc AS uuid)"
            ),
            {"sid": key, "doc": document_id},
        )
        result = db.execute(
            text(
                "DELETE FROM onboarding_rag_documents WHERE session_id = :sid AND id = CAST(:doc AS uuid)"
            ),
            {"sid": key, "doc": document_id},
        )
    return bool(result.rowcount)


def delete_scope(user_id: UUID | str, kind: str, scope_id: str) -> None:
    from sqlalchemy import text

    from app.core.database import get_db_session

    key = scope_key(user_id, kind, scope_id)
    with get_db_session() as db:
        db.execute(text("DELETE FROM onboarding_rag_chunks WHERE session_id = :sid"), {"sid": key})
        db.execute(
            text("DELETE FROM onboarding_rag_documents WHERE session_id = :sid"), {"sid": key}
        )
        db.execute(text("DELETE FROM onboarding_rag_jobs WHERE session_id = :sid"), {"sid": key})


async def retrieve(
    user_id: UUID | str,
    organization_id: Optional[UUID | str],
    scopes: Sequence[tuple[str, str]],
    query: str,
) -> tuple[str, list[str]]:
    """Best passages across the chat and its library for this turn. Empty when nothing is filed."""
    from app.features.onboarding_rag.embeddings import embed_query
    from app.features.onboarding_rag.vector_store import all_chunks, search

    keys = [scope_key(user_id, kind, scope_id) for kind, scope_id in scopes if scope_id]
    if not keys:
        return "", []
    question = (query or "").strip()
    stored: dict[str, list[Passage]] = {}
    for key in keys:
        try:
            rows = all_chunks(key, limit=400, organization_id=organization_id)
        except Exception:
            logger.info("desk_rag.read_failed scope=%s", key)
            rows = []
        stored[key] = [Passage(row.filename, row.content_text or "", 0.0) for row in rows]
    if not any(stored.values()):
        return "", []

    ranked: list[Passage] = []
    vector = None
    if len(question) >= 3:
        try:
            vector = await embed_query(question)
        except Exception:
            logger.info("desk_rag.query_embed_failed")
    for key, passages in stored.items():
        if not passages:
            continue
        hits: list[Passage] = []
        if vector is not None:
            try:
                hits = [
                    Passage(row.filename, row.content_text or "", 1.0 - float(row.distance))
                    for row in search(key, vector, _TOP_K, organization_id=organization_id)
                ]
            except Exception:
                logger.info("desk_rag.search_failed scope=%s", key)
        if not hits:
            hits = [Passage(p.filename, p.text, 0.5) for p in keyword_rank(question, passages)]
        ranked.extend(hits)
    ranked.sort(key=lambda passage: passage.score, reverse=True)
    return format_passages(ranked)
