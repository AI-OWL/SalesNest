"""Workspace knowledge: RAG ingestion of uploads and retrieval for Kota, briefs, and bots.

Reuses the onboarding RAG readers, chunker, embeddings, and field extractor. It skips
`run_ingestion` itself, which sends onboarding emails and queues an ops review.
State and extracted facts live in the document's metadata, so removing a document removes them.
"""

from __future__ import annotations

import asyncio
import io
import logging
import math
import re
import tempfile
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path, PurePath
from typing import Optional
from uuid import UUID, uuid4

from sqlalchemy import text

from app.core.config import settings
from app.core.database import get_db_session
from app.features.analytics_hub import data as hub
from app.features.onboarding_rag import pipeline, vector_store
from app.features.onboarding_rag.chunking import chunk_document
from app.features.onboarding_rag.document_sections import (
    chunk_sources_for_value,
    extract_document_sections,
    value_supported_by_context,
)
from app.features.onboarding_rag.embeddings import embed_query, embed_texts, to_pgvector_literal
from app.features.onboarding_rag.extraction import (
    ExtractedDocument,
    approx_token_count,
    docling_is_available,
    extract_document,
    text_to_document,
)
from app.features.onboarding_rag.extractor_llm import extract_group
from app.features.onboarding_rag.field_registry import (
    FIELD_BY_KEY,
    FIELD_SPECS,
    FieldSpec,
    field_label,
)
from app.features.onboarding_rag.retrieval import (
    CORPUS_SCAN_LIMIT,
    GROUP_CONTEXT_LIMIT,
    merge_retrieved,
    query_tokens,
    rank_chunks_for_queries,
)

from . import schemas as s
from .service import _DOCS, Ctx, _publish, audit, context, js, now_utc, one, q, run

logger = logging.getLogger(__name__)

MAX_DOCS = 200
MAX_CHARS = 600_000
MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024
TEXT_TYPES = [".txt", ".md", ".csv"]
BASE_TYPES = [".pdf", ".docx"]
DOCLING_TYPES = [".pptx", ".xlsx", ".html"]
BUSY = ("queued", "reading", "indexing", "extracting")
STALE = timedelta(minutes=20)
# Own threads, so waiting uploads never occupy request workers.
_POOL = ThreadPoolExecutor(3, thread_name_prefix="knowledge")

GROUPS = {
    "overview": "Overview",
    "company": "Company",
    "products": "Product & pricing",
    "icp": "Customers",
    "sales_process": "Sales process",
    "sales_team": "Sales team",
    "training": "Training",
    "communication": "Culture & guardrails",
}
# Covers whatever a document says that the fixed onboarding fields don't ask for.
_EXTRA = [
    FieldSpec(
        "overview.summary",
        "overview",
        "summary",
        "overview",
        "what this document is about and who it is for, in one or two sentences",
    ),
    FieldSpec(
        "overview.key_points",
        "overview",
        "key_points",
        "overview",
        "the most important specific facts, rules, policies, numbers, steps, and guidelines "
        "a salesperson should know from this document, up to 10",
        "list",
    ),
]
_SPECS = {f.key: f for f in [*_EXTRA, *FIELD_SPECS]}
_LABELS = {
    "overview.summary": "Summary",
    "overview.key_points": "Key points",
    "company_setup.organization_name_detail": "Company details",
    "products.key_features_or_differentiators": "Features & differentiators",
    "icp.primary_buyer_first_call_priorities": "First-call priorities",
    "icp.secondary_personas": "Other stakeholders",
    "training.new_hire_failure_reasons": "Why new hires struggle",
    "communication.off_limits_topics": "Off-limits topics",
}
# Near-duplicates of another field, kept only when the main one is missing.
_SHADOWS = {
    "company_setup.industry_detail": "company_setup.industry_description",
    "company_setup.market_niche_detail": "company_setup.market_niche",
    "products.deal_economics": "products.pricing_model",
}


def label(key: str) -> str:
    return _LABELS.get(key) or field_label(key)


def accepted_types() -> list[str]:
    return BASE_TYPES + (DOCLING_TYPES if docling_is_available() else []) + TEXT_TYPES


# --- reading ---


def _clean(t: str) -> str:
    t = (t or "").encode("utf-8", "ignore").decode().replace("\x00", "").replace("\r\n", "\n")
    return re.sub(r"\n{3,}", "\n\n", t).strip()


def _docx(content: bytes) -> str:
    """Keeps headings as markdown and tables in place, which the basic reader drops."""
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    try:
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            if sum(i.file_size for i in z.infolist()) > 150 * 1024 * 1024:
                raise ValueError("That document is too large to read")
        doc = Document(io.BytesIO(content))
    except ValueError:
        raise
    except Exception as e:
        raise ValueError("We couldn't open that Word document") from e
    parts = []
    for el in doc.element.body.iterchildren():
        if el.tag.endswith("}p"):
            p = Paragraph(el, doc)
            t = p.text.strip()
            if not t:
                continue
            style = (p.style.name if p.style is not None else "") or ""
            level = re.match(r"Heading (\d)", style)
            if style == "Title":
                t = f"# {t}"
            elif level:
                t = f"{'#' * min(int(level[1]) + 1, 6)} {t}"
            elif "List" in style:
                t = f"- {t}"
            parts.append(t)
        elif el.tag.endswith("}tbl"):
            rows = []
            for row in Table(el, doc).rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    rows.append(" | ".join(dict.fromkeys(cells)))
            if rows:
                parts.append("\n".join(rows))
    return "\n\n".join(parts)


def check_file(filename: str, content: bytes) -> str:
    ext = PurePath(filename).suffix.lower()
    if ext not in accepted_types():
        names = ", ".join(t[1:].upper() for t in accepted_types())
        raise ValueError(f"Upload one of these file types: {names}")
    if len(content) > MAX_FILE_SIZE_BYTES:
        raise ValueError("Files can be up to 20 MB")
    if not content:
        raise ValueError("This file is empty")
    return ext


def read_file(filename: str, content: bytes) -> ExtractedDocument:
    ext = check_file(filename, content)
    if ext in TEXT_TYPES:
        doc = text_to_document(filename, content.decode("utf-8-sig", errors="replace"), "document")
    elif ext == ".docx" and not docling_is_available():
        doc = text_to_document(filename, _docx(content), "document")
        doc.backend = "basic"
    else:
        with tempfile.TemporaryDirectory() as tmp:
            # Docling keys its output by file stem in a shared folder.
            path = Path(tmp) / f"{uuid4().hex}{ext}"
            path.write_bytes(content)
            doc = extract_document(path)
            if ext == ".docx" and (doc is None or doc.backend == "basic"):
                doc = text_to_document(filename, _docx(content), "document")
                doc.backend = "basic"
    if doc is None:
        raise ValueError("We couldn't read any text in that file. It may be scanned or protected.")
    doc.filename, doc.source_type = filename, "document"
    for p in doc.pages:
        p.text = _clean(p.text)
    doc.pages = [p for p in doc.pages if p.text]
    doc.markdown = _clean(doc.markdown)
    return _sized(doc)


def extract(filename: str, content: bytes) -> str:
    return read_file(filename, content).full_text


def _sized(doc: ExtractedDocument) -> ExtractedDocument:
    n = sum(len(p.text) for p in doc.pages)
    if n < 10:
        raise ValueError("We couldn't find enough text to read")
    if n > MAX_CHARS:
        raise ValueError("That document is too long. Split it into smaller parts.")
    return doc


# --- state ---


def _scope(org_id) -> dict:
    return {"org": org_id, "ns": f"org:{org_id}"}


def _meta(r: dict) -> dict:
    return r["metadata"] if isinstance(r.get("metadata"), dict) else {}


def _state(r: dict) -> dict:
    rag = dict(_meta(r).get("rag") or {})
    if not rag:
        return {"status": "unprocessed", "progress": 0}
    if rag.get("status") in BUSY and now_utc() - datetime.fromisoformat(rag["at"]) > STALE:
        rag.update(status="failed", error="Processing was interrupted. Try again.")
    return rag


def _set(doc_id, run_id: str, **patch) -> bool:
    """Updates pipeline state unless the document was removed or a newer run took over."""
    with get_db_session() as db:
        return bool(
            run(
                db,
                """UPDATE onboarding_rag_documents SET metadata = jsonb_set(metadata::jsonb, '{rag}',
                       (metadata::jsonb -> 'rag') || CAST(:p AS jsonb))
                   WHERE id = :id AND metadata::jsonb -> 'rag' ->> 'run' = :r""",
                id=doc_id,
                r=run_id,
                p=js({**patch, "at": now_utc().isoformat()}),
            )
        )


def _fresh() -> dict:
    return {
        "run": uuid4().hex,
        "status": "queued",
        "progress": 5,
        "at": now_utc().isoformat(),
        "error": None,
        "warning": None,
    }


# --- ingestion ---


async def _embed(texts: list[str], timeout: float = 0) -> Optional[list[list[float]]]:
    global _down_until
    if not settings.OPENAI_API_KEY or not texts or time.monotonic() < _down_until:
        return None
    try:
        # The client retries for a long while; fall back to keywords sooner.
        return await asyncio.wait_for(embed_texts(texts), timeout or min(90, 25 + len(texts) / 10))
    except Exception as e:
        _down_until = time.monotonic() + 60
        logger.warning("knowledge embedding failed: %s", type(e).__name__)
        return None


def _fact(key: str, value, confidence: float, pages) -> dict:
    items = value if isinstance(value, list) else [value]
    items = [str(v).strip()[:2000] for v in items if str(v or "").strip()][:15]
    return {
        "key": key,
        "label": label(key),
        "group": GROUPS.get(_SPECS[key].group, "Other"),
        "values": items,
        "confidence": round(confidence, 2),
        "pages": sorted({p for p in pages if p})[:5],
    }


def _spread(chunks: list, n: int) -> list:
    """An even sample across the document, for the summary."""
    if len(chunks) <= n:
        return chunks
    return [chunks[i * (len(chunks) - 1) // (n - 1)] for i in range(n)]


def tidy(facts: dict[str, dict]) -> list[dict]:
    order = list(GROUPS.values())
    kept = [f for k, f in facts.items() if f["values"] and _SHADOWS.get(k) not in facts]
    rank = {k: i for i, k in enumerate(_SPECS)}
    return sorted(kept, key=lambda f: (order.index(f["group"]), rank[f["key"]]))


def _overview_fact(spec: FieldSpec, ext, by_number: dict) -> Optional[dict]:
    """Summaries paraphrase, so they pass a looser wording check, one point at a time."""
    if ext.confidence < 0.45:
        return None
    value = pipeline._normalize_value(spec, ext.value)
    context = "\n".join(c.content_text for c in by_number.values())
    kept = [
        v
        for v in (value if isinstance(value, list) else [value])
        if v and value_supported_by_context(v, context, min_ratio=0.4)
    ]
    pages = [by_number[n].page_no for n in ext.source_numbers if n in by_number]
    return _fact(spec.key, kept, ext.confidence, pages)


async def extract_facts(sid: str, org_id, chunks: list, embedded: bool, full_text: str, on_step):
    """(facts, whether AI extraction ran)."""
    facts: dict[str, dict] = {}
    groups: dict[str, list[FieldSpec]] = {}
    for f in _SPECS.values():
        groups.setdefault(f.group, []).append(f)
    ai_ok = False
    if settings.OPENAI_API_KEY:
        # The extractor prompt holds 28k characters, counting a header per chunk.
        whole = (
            sum(len(c.content_text) + len(c.filename) + len(c.section or "") + 20 for c in chunks)
            <= 26_000
        )
        vecs = {}
        if embedded and not whole:
            queries = [f.query for f in FIELD_SPECS]
            got = await _embed(queries, 30)
            vecs = dict(zip(queries, got or []))
        done = 0

        async def one_group(name: str, specs: list[FieldSpec]) -> bool:
            nonlocal done
            queries = [f.query for f in specs]
            if whole:
                picked = chunks
            elif name == "overview":
                picked = _spread(chunks, GROUP_CONTEXT_LIMIT)
            else:
                hits = []
                mine = {(c.filename, c.chunk_index, c.content_text) for c in chunks}
                for qy in queries:
                    if qy in vecs:
                        near = await asyncio.to_thread(
                            vector_store.search, sid, vecs[qy], 8, organization_id=org_id
                        )
                        hits += [
                            h for h in near if (h.filename, h.chunk_index, h.content_text) in mine
                        ][:3]
                words = rank_chunks_for_queries(chunks, queries, limit=GROUP_CONTEXT_LIMIT)
                picked = merge_retrieved(hits[:12], words, limit=GROUP_CONTEXT_LIMIT)
            ctx, by_number = pipeline._to_context_chunks(picked)
            try:
                got = await asyncio.wait_for(extract_group(name, specs, ctx), 150)
            except Exception as e:
                logger.warning("knowledge extraction failed group=%s: %s", name, type(e).__name__)
                got = {}
            for spec in specs:
                ext = got.get(spec.key)
                if not ext:
                    continue
                if name == "overview":
                    fact = _overview_fact(spec, ext, by_number)
                else:
                    payload = pipeline._field_payload(spec, ext, by_number)
                    fact = payload and _fact(
                        spec.key,
                        payload["value"],
                        payload["confidence"],
                        [src.get("page") for src in payload["sources"]],
                    )
                if fact and fact["values"]:
                    facts[spec.key] = fact
            done += 1
            on_step(done / len(groups))
            return bool(got)

        ai_ok = any(await asyncio.gather(*(one_group(n, g) for n, g in groups.items())))

    # Labeled sections fill whatever the model left out.
    for key, body in extract_document_sections(full_text).items():
        if key in facts or key not in FIELD_BY_KEY:
            continue
        value = pipeline._normalize_value(FIELD_BY_KEY[key], body)
        pages = [h.page_no for h in chunk_sources_for_value(chunks, body)]
        facts[key] = _fact(key, value, 0.9, pages)
    return tidy(facts), ai_ok


async def _ingest(
    doc_id,
    run_id: str,
    org_id,
    sid: str,
    title: str,
    kind: str,
    content: Optional[bytes],
    body: Optional[str],
    auth=None,
) -> None:
    def step(**patch):
        if not _set(doc_id, run_id, **patch):
            raise LookupError("superseded")

    step(status="reading", progress=10)
    with get_db_session() as db:
        stored = q(
            db,
            """SELECT chunk_index, page_no, section, source_type, filename, content_text,
                   embedding IS NOT NULL AS embedded FROM onboarding_rag_chunks
               WHERE document_id = :id AND organization_id = :org ORDER BY chunk_index""",
            id=doc_id,
            org=org_id,
        )
    if stored:  # retry or an older upload: work from the stored text
        chunks = [vector_store._to_retrieved(r, 0.0) for r in stored]
        full_text = rejoin([c.content_text for c in chunks])
        embedded = all(r["embedded"] for r in stored)
        with get_db_session() as db:
            before = (
                _state(
                    one(
                        db,
                        "SELECT metadata FROM onboarding_rag_documents WHERE id = :id",
                        id=doc_id,
                    )
                    or {}
                ).get("facts")
                or []
            )
        step(status="indexing", progress=30)
        if not embedded:
            vecs = await _embed([c.content_text for c in chunks])
            if vecs:
                embedded = _store_vectors(doc_id, org_id, chunks, vecs)
    else:
        before = []
        if content is not None:
            doc = await asyncio.to_thread(read_file, title, content)
        else:
            doc = _sized(text_to_document(title, _clean(body or ""), kind))
        full_text = doc.full_text
        chunks = chunk_document(doc)
        step(status="indexing", progress=30)
        vecs = await _embed([c.content_text for c in chunks])
        step(progress=45)
        with get_db_session() as db:
            run(
                db,
                """UPDATE onboarding_rag_documents SET num_pages = :n, char_count = :c,
                       extraction_backend = :b WHERE id = :id""",
                n=doc.num_pages or len(doc.pages),
                c=len(full_text),
                b=doc.backend[:20],
                id=doc_id,
            )
        embedded = False
        if vecs:
            try:
                vector_store.store_chunks(sid, str(doc_id), chunks, vecs, organization_id=org_id)
                embedded = True
            except Exception as e:
                logger.warning("knowledge vector store failed: %s", type(e).__name__)
        if not embedded:
            vector_store.store_chunks_text_only(sid, str(doc_id), chunks, organization_id=org_id)

    step(status="extracting", progress=55, embedded=embedded, chunks=len(chunks))
    facts, ai_ok = await extract_facts(
        sid, org_id, chunks, embedded, full_text, lambda f: step(progress=55 + int(40 * f))
    )
    warning = None
    if not ai_ok and before:
        facts = before
    if not ai_ok:
        warning = (
            "AI extraction wasn't available, so only clearly labeled sections were read. "
            "The full text is still searchable."
        )
    elif not embedded:
        warning = "Semantic indexing wasn't available, so this document is searched by keyword."
    step(
        status="partial" if warning else "ready",
        progress=100,
        warning=warning,
        facts=facts,
        tier=pipeline._decide_tier(approx_token_count(full_text)),
    )
    if auth is not None:
        with get_db_session() as db:
            _refresh_bots(context(db, auth), doc_id)


def _store_vectors(doc_id, org_id, chunks, vecs) -> bool:
    try:
        with get_db_session() as db:
            db.execute(
                text(
                    """UPDATE onboarding_rag_chunks SET embedding = CAST(:v AS vector)
                        WHERE document_id = :id AND organization_id = :org AND chunk_index = :i"""
                ),
                [
                    {"v": to_pgvector_literal(v), "id": doc_id, "org": org_id, "i": c.chunk_index}
                    for c, v in zip(chunks, vecs)
                ],
            )
        return True
    except Exception as e:
        logger.warning("knowledge vector update failed: %s", type(e).__name__)
        return False


def start(job: dict) -> None:
    _POOL.submit(ingest, job)


def ingest(job: dict) -> None:
    """Background entry point. Never raises."""
    try:
        asyncio.run(_ingest(**job))
    except Exception as e:
        if type(e) is not LookupError:
            _fail(job, e)


def _fail(job: dict, e: Exception) -> None:
    known = type(e) is ValueError
    if not known:
        logger.error("knowledge ingestion failed doc=%s", job["doc_id"], exc_info=e)
    try:
        _set(
            job["doc_id"],
            job["run_id"],
            status="failed",
            error=str(e) if known else "Something went wrong while processing this document.",
        )
    except Exception:
        logger.exception("couldn't record knowledge failure")


# --- API ---

_COLS = """id, filename AS title, source_type AS kind, char_count AS chars, num_pages AS pages,
    created_at, metadata, job_id, session_id"""


def _out(c: Ctx, r: dict) -> dict:
    m, rag = _meta(r), _state(r)
    return {
        "id": str(r["id"]),
        "title": r["title"],
        "kind": r["kind"],
        "chars": r["chars"],
        "pages": r["pages"],
        "created_at": r["created_at"],
        "added_by": m.get("added_by_name"),
        "removable": c.sees_all or m.get("added_by") == str(c.user_id),
        "status": rag["status"],
        "progress": rag.get("progress", 0),
        "error": rag.get("error"),
        "warning": rag.get("warning"),
        "fact_count": len(rag.get("facts") or []),
    }


def _rows(c: Ctx) -> list[dict]:
    return hub.optional(
        c.db,
        lambda: q(
            c.db,
            f"""SELECT {_COLS} FROM onboarding_rag_documents
                WHERE {_DOCS} ORDER BY created_at DESC LIMIT {MAX_DOCS}""",
            **_scope(c.org_id),
        ),
    )


def list_knowledge(auth) -> list[s.KnowledgeOut]:
    with get_db_session() as db:
        c = context(db, auth)
        return [s.KnowledgeOut(**_out(c, r)) for r in _rows(c)]


def _doc(c: Ctx, doc_id: UUID, lock: bool = False) -> dict:
    r = one(
        c.db,
        f"""SELECT {_COLS} FROM onboarding_rag_documents WHERE {_DOCS} AND id = :id
            {"FOR UPDATE" if lock else ""}""",
        id=doc_id,
        **_scope(c.org_id),
    )
    if not r:
        raise LookupError("Document not found")
    return r


def rejoin(parts: list[str]) -> str:
    """Stitches overlapping chunks back together for reading."""
    out = ""
    for p in parts:
        p = re.sub(r"^\[Section: [^\n]*\]\n", "", p or "")
        probe = p[:60]
        at = out.rfind(probe, max(0, len(out) - 400)) if len(probe) == 60 else -1
        if at >= 0 and p.startswith(out[at:]):
            out += p[len(out) - at :]
        else:
            out += ("\n\n" if out else "") + p
    return out


def _shown(r: dict) -> list[dict]:
    """Page numbers only mean something for paginated files."""
    paged = r["pages"] > 1
    return [{**f, "pages": f["pages"] if paged else []} for f in _state(r).get("facts") or []]


def get_knowledge(auth, doc_id: UUID) -> s.KnowledgeDetailOut:
    with get_db_session() as db:
        c = context(db, auth)
        r = _doc(c, doc_id)
        rows = q(
            db,
            """SELECT content_text FROM onboarding_rag_chunks
               WHERE organization_id = :org AND document_id = :id ORDER BY chunk_index LIMIT 41""",
            org=c.org_id,
            id=doc_id,
        )
        rag = _state(r)
        return s.KnowledgeDetailOut(
            **_out(c, r),
            content=rejoin([x["content_text"] for x in rows[:40]]),
            truncated=len(rows) > 40,
            facts=_shown(r),
            embedded=bool(rag.get("embedded")),
            retryable=bool(rows) and rag["status"] not in BUSY and _out(c, r)["removable"],
        )


def _create(auth, title: str, kind: str, content=None, body=None):
    title = " ".join(title.replace("\x00", "").split())[:200] or "Untitled"
    rag = _fresh()
    with get_db_session() as db:
        c = context(db, auth)
        scope = _scope(c.org_id)
        n = one(db, f"SELECT count(*) AS n FROM onboarding_rag_documents WHERE {_DOCS}", **scope)
        if n["n"] >= MAX_DOCS:
            raise ValueError(f"The knowledge base holds up to {MAX_DOCS} documents")
        who = one(db, "SELECT full_name, email FROM profiles WHERE id = :u", u=c.user_id) or {}
        # Onboarding sessions are readable by id alone, so this id is never exposed.
        sid = f"kb:{uuid4()}"
        job = one(
            db,
            """INSERT INTO onboarding_rag_jobs (session_id, status, progress, organization_id,
                   vector_namespace) VALUES (:sid, 'completed', 100, :org, :ns) RETURNING id""",
            sid=sid,
            **scope,
        )["id"]
        meta = {
            "added_by": str(c.user_id),
            "added_by_name": who.get("full_name") or who.get("email"),
            "rag": rag,
        }
        doc_id = one(
            db,
            """INSERT INTO onboarding_rag_documents (session_id, job_id, filename, source_type,
                   metadata, organization_id, vector_namespace)
               VALUES (:sid, :job, :t, :k, CAST(:m AS jsonb), :org, :ns) RETURNING id""",
            sid=sid,
            job=job,
            t=title,
            k=kind,
            m=js(meta),
            **scope,
        )["id"]
        audit(c, "knowledge.added", f"Added “{title}” to the knowledge base")
        out = s.KnowledgeOut(**_out(c, _doc(c, doc_id)))
        return out, dict(
            doc_id=doc_id,
            run_id=rag["run"],
            org_id=c.org_id,
            sid=sid,
            title=title,
            kind=kind,
            content=content,
            body=body,
        )


def add_note(auth, title: str, body: str):
    return _create(auth, title, "note", body=body)


def upload_knowledge(auth, filename: str, content: bytes):
    name = PurePath((filename or "").replace("\\", "/")).name
    check_file(name, content)
    return _create(auth, name, "document", content=content)


def reprocess(auth, doc_id: UUID):
    with get_db_session() as db:
        c = context(db, auth)
        r = _doc(c, doc_id, lock=True)
        if not _out(c, r)["removable"]:
            raise PermissionError("Only the uploader or an admin with full access can change this")
        old = _state(r)
        if old["status"] in BUSY:
            raise ValueError("This document is already being processed")
        if not one(
            db,
            "SELECT 1 AS x FROM onboarding_rag_chunks WHERE document_id = :id LIMIT 1",
            id=doc_id,
        ):
            raise ValueError("There's no stored text for this document. Upload the file again.")
        rag = {**_fresh(), "facts": old.get("facts") or [], "embedded": old.get("embedded", False)}
        r["metadata"] = {**_meta(r), "rag": rag}
        run(
            db,
            "UPDATE onboarding_rag_documents SET metadata = CAST(:m AS jsonb) WHERE id = :id",
            m=js(r["metadata"]),
            id=doc_id,
        )
        return s.KnowledgeOut(**_out(c, r)), dict(
            doc_id=doc_id,
            run_id=rag["run"],
            org_id=c.org_id,
            sid=r["session_id"],
            title=r["title"],
            kind=r["kind"],
            content=None,
            body=None,
            auth=auth,
        )


def remove_fact(auth, doc_id: UUID, key: str) -> None:
    with get_db_session() as db:
        c = context(db, auth)
        r = _doc(c, doc_id, lock=True)
        if not _out(c, r)["removable"]:
            raise PermissionError("Only the uploader or an admin with full access can change this")
        rag = _state(r)
        if rag["status"] in BUSY:
            raise ValueError("Wait for processing to finish")
        facts = rag.get("facts") or []
        kept = [f for f in facts if f["key"] != key]
        if len(kept) == len(facts):
            raise LookupError("That detail wasn't found")
        meta = {**_meta(r), "rag": {**rag, "facts": kept}}
        run(
            db,
            "UPDATE onboarding_rag_documents SET metadata = CAST(:m AS jsonb) WHERE id = :id",
            m=js(meta),
            id=doc_id,
        )
        _refresh_bots(c, doc_id)
        audit(c, "knowledge.updated", f"Removed {label(key)} from “{r['title']}”")


def _refresh_bots(c: Ctx, doc_id) -> None:
    """Published bots carry their grounding in the prompt."""
    for bot in q(
        c.db,
        """SELECT * FROM ai_roleplay_bots WHERE org_id = :org
                          AND :d = ANY(grounding_doc_ids) AND archived_at IS NULL
                          AND scenario_id IS NOT NULL""",
        d=str(doc_id),
        org=c.org_id,
    ):
        _publish(c, bot)


def delete_knowledge(auth, doc_id: UUID) -> None:
    with get_db_session() as db:
        c = context(db, auth)
        doc = _doc(c, doc_id, lock=True)
        if not _out(c, doc)["removable"]:
            raise PermissionError("Only the uploader or an admin with full access can remove this")
        run(db, "DELETE FROM onboarding_rag_chunks WHERE document_id = :id", id=doc_id)
        run(
            db,
            "DELETE FROM onboarding_rag_documents WHERE id = :id AND organization_id = :org",
            id=doc_id,
            org=c.org_id,
        )
        if doc["session_id"].startswith("kb:"):
            run(db, "DELETE FROM onboarding_rag_jobs WHERE id = :id", id=doc["job_id"])
        bots = q(
            db,
            """UPDATE ai_roleplay_bots SET grounding_doc_ids = array_remove(grounding_doc_ids, :d)
               WHERE org_id = :org AND :d = ANY(grounding_doc_ids) RETURNING *""",
            d=str(doc_id),
            org=c.org_id,
        )
        for bot in bots:
            if bot["archived_at"] is None and bot["scenario_id"]:
                _publish(c, bot)
        audit(c, "knowledge.removed", f"Removed “{doc['title']}” from the knowledge base")


# --- retrieval ---

_FILLER = set(
    "tell give show make create draft build write should would could does did our ours please "
    "know need want get let say says said document documents knowledge base".split()
)
MAX_DISTANCE = 0.72  # text-embedding-3-small cosine distance; looser matches are noise
_down_until = 0.0


def _vector(question: str, timeout: float = 6) -> Optional[list[float]]:
    global _down_until
    if not settings.OPENAI_API_KEY or time.monotonic() < _down_until or not question.strip():
        return None
    try:
        asyncio.get_running_loop()
        return None
    except RuntimeError:
        pass
    try:
        return asyncio.run(asyncio.wait_for(embed_query(question[:4000]), timeout))
    except Exception as e:
        _down_until = time.monotonic() + 60
        logger.warning("knowledge query embedding failed: %s", type(e).__name__)
        return None


def query_vector(auth, question: str) -> Optional[list[float]]:
    """Embeds a question when the workspace has indexed documents. Call outside a DB session."""
    if not settings.OPENAI_API_KEY or time.monotonic() < _down_until or not question.strip():
        return None
    with get_db_session() as db:
        hit = hub.optional(
            db,
            lambda: q(
                db,
                f"""SELECT 1 AS x FROM onboarding_rag_chunks ch WHERE ch.organization_id = :org
                AND ch.embedding IS NOT NULL AND ch.document_id IN
                (SELECT id FROM onboarding_rag_documents WHERE ({_DOCS})
                 OR (organization_id = :org AND session_id LIKE 'acl:%')) LIMIT 1""",
                **_scope(auth.org_id),
            ),
        )
    return _vector(question) if hit else None


def _terms(t: str) -> list[str]:
    # Crude stemming so "discounts" finds "discount".
    return [
        w[:-1] if len(w) > 4 and w.endswith("s") and not w.endswith("ss") else w
        for w in dict.fromkeys(query_tokens(t))
        if w not in _FILLER
    ]


def rank(question: str, texts: list[str]) -> list[tuple[float, int]]:
    """(coverage 0..1, index) of matching texts, weighting rare terms higher."""
    terms = _terms(question)[:24]
    if not terms or not texts:
        return []
    low = [t.lower() for t in texts]
    hits = [[t in x for t in terms] for x in low]
    weight = [math.log(1 + len(low) / (1 + sum(h[i] for h in hits))) for i in range(len(terms))]
    total = sum(weight)
    scored = [(sum(w for w, on in zip(weight, h) if on) / total, i) for i, h in enumerate(hits)]
    return sorted((x for x in scored if x[0] > 0), key=lambda x: -x[0])


def _cite(r: dict) -> str:
    where = r["filename"] + (f", p.{r['page_no']}" if r["paged"] and r["page_no"] else "")
    return f"[{where}] {r['content_text'][:1500]}"


def _line(f: dict, title: str) -> str:
    pages = f", p.{', '.join(map(str, f['pages']))}" if f["pages"] else ""
    return f"[{title}{pages}] {f['label']}: {'; '.join(f['values'])}"[:1200]


def _fit(parts: list[str], limit: int) -> str:
    out, used = [], 0
    for p in parts:
        if used + len(p) > limit:
            if limit - used > 300:
                out.append(p[: limit - used])
            break
        out.append(p)
        used += len(p) + 1
    return "\n".join(out)


def retrieve(
    c: Ctx,
    question: str,
    vec: Optional[list[float]] = None,
    limit: int = 6000,
    doc_ids: Optional[list[str]] = None,
    fallback: bool = False,
    extra: Optional[list[dict]] = None,
) -> str:
    """Extracted facts plus the best passages, fusing vector and keyword rankings.
    `extra` searches only those already-authorized rows."""
    docs = (
        extra
        if extra is not None
        else [r for r in _rows(c) if doc_ids is None or str(r["id"]) in doc_ids]
    )
    if not docs:
        return ""
    ids = "{" + ",".join(str(r["id"]) for r in docs) + "}"
    paged = {r["id"] for r in docs if r["pages"] > 1}
    base = """FROM onboarding_rag_chunks WHERE organization_id = :org
              AND document_id = ANY(CAST(:ids AS uuid[]))"""
    cols = "id, document_id, filename, page_no, chunk_index, content_text"
    corpus = q(
        c.db,
        f"SELECT {cols} {base} ORDER BY created_at DESC, chunk_index LIMIT :n",
        org=c.org_id,
        ids=ids,
        n=CORPUS_SCAN_LIMIT,
    )
    near = []
    # Chosen documents that don't fit whole get semantic ranking too.
    if (
        vec is None
        and doc_ids
        and sum(len(r["content_text"]) for r in corpus) > limit
        and any(_state(r).get("embedded", True) for r in docs)
    ):
        vec = _vector(question, 4)
    if vec:
        near = q(
            c.db,
            f"""SELECT {cols}, embedding <=> CAST(:v AS vector) AS d {base}
                 AND embedding IS NOT NULL ORDER BY d LIMIT 10""",
            org=c.org_id,
            ids=ids,
            v=to_pgvector_literal(vec),
        )
        near = [r for r in near if r["d"] <= MAX_DISTANCE or fallback]
    floor = 0.05 if fallback else 0.2
    words = [
        corpus[i]
        for score, i in rank(question, [f"{r['filename']} {r['content_text']}" for r in corpus])[
            :10
        ]
        if score >= floor
    ]
    fused: dict = {}
    for ranking in (near, words):
        for i, r in enumerate(ranking):
            fused.setdefault(r["id"], [0.0, r])[0] += 1 / (20 + i)
    best = [r for _, r in sorted(fused.values(), key=lambda x: -x[0])]
    if fallback and len(best) < 4:
        seen = {r["id"] for r in best}
        best += [r for r in sorted(corpus, key=lambda r: r["chunk_index"]) if r["id"] not in seen][
            :4
        ]

    facts = [(f, r["title"]) for r in docs for f in _shown(r)]
    hay = [
        f"{f['label']} {_SPECS[f['key']].query if f['key'] in _SPECS else ''} "
        f"{' '.join(f['values'])}"
        for f, _ in facts
    ]
    chosen = [facts[i] for score, i in rank(question, hay)[:8] if score >= floor + 0.05]
    if fallback:
        chosen += [x for x in facts if x not in chosen and x[0]["key"] in _CORE][:10]
    head = _fit([_line(f, t) for f, t in chosen], limit * 2 // 5 if best else limit)
    body = _fit([_cite({**r, "paged": r["document_id"] in paged}) for r in best], limit - len(head))
    return "\n".join(x for x in (head, body) if x)


_CORE = {
    "overview.summary",
    "overview.key_points",
    "products.one_line_pitch",
    "products.core_product_service",
    "products.pricing_model",
    "products.top_competitors",
    "products.key_features_or_differentiators",
    "icp.ideal_customer_profile",
    "icp.primary_buyer_persona",
    "icp.pain_points",
    "icp.common_objections",
    "sales_process.scripts_and_closing",
}


def profile(c: Ctx) -> dict:
    """The newest extracted value for each field across the workspace."""
    out: dict = {}
    for r in _rows(c):
        for f in _shown(r):
            if f["key"] in _CORE and not f["key"].startswith("overview.") and f["label"] not in out:
                out[f["label"]] = f["values"] if len(f["values"]) > 1 else f["values"][0]
    return out


_GUIDE_QUERIES = [
    "rules policy must never always required guidelines do not",
    "sales process discovery qualification method steps call",
    "objections competitors pricing discount claims promises",
    "customer buyer persona pain points priorities",
    "compliance off-limits prohibited brand tone",
]


def select_passages(body: str, limit: int) -> str:
    """The passages of a long text most useful for writing sales guidelines, in reading order."""
    if len(body) <= limit:
        return body
    chunks = chunk_document(text_to_document("doc", body, "document"))
    texts = [c.content_text for c in chunks]
    order: list[int] = []
    rankings = [[i for _, i in rank(qy, texts)[:40]] for qy in _GUIDE_QUERIES]
    rankings.append([c.chunk_index for c in _spread(chunks, 20)])
    for depth in range(40):
        order += [r[depth] for r in rankings if depth < len(r)]
    picked, used = [], 0
    for i in dict.fromkeys(order):
        if used + len(texts[i]) + 2 > limit:
            continue
        picked.append(i)
        used += len(texts[i]) + 2
    return "\n\n".join(texts[i] for i in sorted(picked)) or body[:limit]


def guideline_source(auth, doc_id: UUID, limit: int) -> tuple[str, str]:
    """A stored document's extracted facts followed by its most relevant passages."""
    with get_db_session() as db:
        c = context(db, auth)
        r = _doc(c, doc_id)
        if _state(r)["status"] in BUSY:
            raise ValueError(f"“{r['title']}” is still being processed")
        head = _fit([f"{f['label']}: {'; '.join(f['values'])}" for f in _shown(r)], limit // 3)
        rows = q(
            db,
            """SELECT content_text FROM onboarding_rag_chunks
                        WHERE organization_id = :org AND document_id = :id ORDER BY chunk_index""",
            org=c.org_id,
            id=doc_id,
        )
        body = rejoin([x["content_text"] for x in rows])
        body = select_passages(body, limit - len(head) - 2)
    return r["title"], "\n\n".join(x for x in (head, body) if x)
