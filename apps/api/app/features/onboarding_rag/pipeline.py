"""
RAG ingestion + autofill orchestration.

Flow:
  1. Extract every source (Docling / basic) in a threadpool.
  2. Route by total token count: small (no ANN) | medium | large.
  3. Chunk all sources; embed + store for medium/large (text-only store for small).
  4. Per field group (in parallel): retrieve context -> batched LLM extraction.
  5. Merge into the AutofillMap with confidence + citations; write progressively.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

from app.config import settings

from . import store, vector_store
from .chunking import Chunk, chunk_document
from .embeddings import embed_query, embed_texts
from .extraction import ExtractedDocument, approx_token_count, extract_document, text_to_document
from .extractor_llm import ContextChunk, ExtractedField, extract_group
from .field_registry import FIELD_BY_KEY, FieldSpec, groups
from .gap_check import evaluate_gap_report
from .schemas import AutofillFieldValue, AutofillSource

logger = logging.getLogger(__name__)

_SUGGEST_FLOOR = 0.45


@dataclass
class SourceInput:
    path: Optional[str] = None
    filename: str = ""
    source_type: str = "document"
    text: Optional[str] = None  # for note / pre-scraped website inputs
    section_id: Optional[str] = None  # upload tab id (company, product, …)


def _decide_tier(total_tokens: int) -> str:
    if total_tokens <= settings.ONBOARDING_RAG_TIER_SMALL_TOKENS:
        return "small"
    if total_tokens <= settings.ONBOARDING_RAG_TIER_MEDIUM_TOKENS:
        return "medium"
    return "large"


def _policy(spec: FieldSpec, value: object, confidence: float) -> str:
    empty = (
        value is None
        or (isinstance(value, str) and not value.strip())
        or (isinstance(value, list) and len(value) == 0)
    )
    if empty or confidence <= 0:
        return "skip"
    if confidence >= spec.auto_apply_threshold:
        return "auto_apply"
    if confidence >= _SUGGEST_FLOOR:
        return "suggest"
    return "skip"


def _normalize_value(spec: FieldSpec, value: object) -> object:
    if spec.kind == "list":
        if isinstance(value, list):
            return [str(x).strip() for x in value if str(x).strip()]
        if isinstance(value, str) and value.strip():
            return [line.strip(" -•\t") for line in value.splitlines() if line.strip()]
        return []
    return ("" if value is None else str(value)).strip()


async def _extract_all(sources: Sequence[SourceInput]) -> List[ExtractedDocument]:
    async def one(src: SourceInput) -> Optional[ExtractedDocument]:
        if src.text is not None:
            return text_to_document(src.filename or "notes", src.text, src.source_type)
        if not src.path:
            return None
        return await asyncio.to_thread(extract_document, src.path)

    results = await asyncio.gather(*(one(s) for s in sources))
    return [d for d in results if d and d.pages]


def _to_context_chunks(retrieved: Sequence) -> Tuple[List[ContextChunk], Dict[int, "object"]]:
    """Number retrieved chunks 1..N for the prompt and build number->chunk map for citations."""
    ctx: List[ContextChunk] = []
    by_number: Dict[int, object] = {}
    for i, r in enumerate(retrieved, start=1):
        ctx.append(
            ContextChunk(
                number=i,
                chunk_index=r.chunk_index,
                filename=r.filename,
                page_no=r.page_no,
                source_type=r.source_type,
                text=r.content_text,
                section=getattr(r, "section", None),
            )
        )
        by_number[i] = r
    return ctx, by_number


async def _retrieve_for_group(session_id: str, specs: Sequence[FieldSpec], tier: str):
    """Return retrieved chunks for a group. Small tier uses all chunks; else ANN per field."""
    if tier == "small":
        return vector_store.all_chunks(session_id, limit=120)

    top_k = settings.ONBOARDING_RAG_TOP_K
    # Embed all field queries in this group in one batch, then search each.
    queries = [spec.query for spec in specs]
    query_vecs = await embed_texts(queries)

    seen: Dict[int, object] = {}
    for vec in query_vecs:
        for hit in await asyncio.to_thread(vector_store.search, session_id, vec, top_k):
            # keep the closest occurrence of each chunk
            prev = seen.get(hit.chunk_index)
            if prev is None or hit.distance < prev.distance:
                seen[hit.chunk_index] = hit
    # Nested subsections need more than 4 hits per query.
    ordered = sorted(seen.values(), key=lambda h: h.distance)[: max(top_k * 6, 24)]
    return ordered


def _build_field_value(
    spec: FieldSpec, ext: ExtractedField, by_number: Dict[int, object]
) -> AutofillFieldValue:
    value = _normalize_value(spec, ext.value)
    policy = _policy(spec, value, ext.confidence)
    sources: List[AutofillSource] = []
    seen_src = set()
    for num in ext.source_numbers:
        r = by_number.get(num)
        if not r:
            continue
        key = (r.filename, r.page_no)
        if key in seen_src:
            continue
        seen_src.add(key)
        sources.append(
            AutofillSource(filename=r.filename, page=r.page_no, source_type=r.source_type)
        )
    return AutofillFieldValue(
        field_key=spec.key,
        step_key=spec.step_key,
        question_key=spec.question_key,
        group=spec.group,
        value=value,
        confidence=round(ext.confidence, 3),
        autofill=policy,
        sources=sources,
    )


async def run_ingestion(job_id: str, session_id: str, sources: Sequence[SourceInput]) -> None:
    """Full pipeline. Updates job + autofill map as it progresses. Never raises to caller."""
    try:
        store.update_job(job_id, status="extracting", progress=10)
        docs = await _extract_all(sources)
        if not docs:
            store.update_job(
                job_id, status="failed", error="No readable text extracted from sources."
            )
            store.upsert_autofill_map(session_id, job_id=job_id, status="failed", fields={})
            return

        total_text = "\n\n".join(d.full_text for d in docs)
        tier = _decide_tier(approx_token_count(total_text))
        store.update_job(
            job_id,
            status="indexing",
            tier=tier,
            progress=30,
            stats={"documents": len(docs), "approx_tokens": approx_token_count(total_text)},
        )

        # Persist documents + chunks (embed for medium/large).
        chunk_offset = 0
        section_by_filename = {
            s.filename: s.section_id for s in sources if s.filename and s.section_id
        }
        for doc in docs:
            section_id = section_by_filename.get(doc.filename)
            doc_meta = {"section_id": section_id} if section_id else {}
            doc_id = store.add_document(
                session_id,
                job_id,
                filename=doc.filename,
                source_type=doc.source_type,
                num_pages=doc.num_pages,
                char_count=doc.char_count,
                extraction_backend=doc.backend,
                metadata=doc_meta,
            )
            chunks: List[Chunk] = chunk_document(doc, start_index=chunk_offset)
            chunk_offset += len(chunks)
            if not chunks:
                continue
            if tier == "small":
                await asyncio.to_thread(
                    vector_store.store_chunks_text_only, session_id, doc_id, chunks
                )
            else:
                vectors = await embed_texts([c.content_text for c in chunks])
                await asyncio.to_thread(
                    vector_store.store_chunks, session_id, doc_id, chunks, vectors
                )

        store.update_job(job_id, status="extracting_fields", progress=55)

        # Per-group retrieval + extraction, concurrently.
        group_specs = groups()
        store.upsert_autofill_map(session_id, job_id=job_id, status="partial", fields={})
        accumulated: Dict[str, dict] = {}

        async def do_group(group_name: str, specs: List[FieldSpec]) -> Dict[str, dict]:
            retrieved = await _retrieve_for_group(session_id, specs, tier)
            ctx, by_number = _to_context_chunks(retrieved)
            extracted = await extract_group(group_name, specs, ctx)
            out: Dict[str, dict] = {}
            for spec in specs:
                ext = extracted.get(spec.key)
                if ext is None:
                    continue
                fv = _build_field_value(spec, ext, by_number)
                if fv.autofill != "skip":
                    out[spec.key] = fv.model_dump()
            return out

        tasks = [do_group(name, specs) for name, specs in group_specs.items()]
        for coro in asyncio.as_completed(tasks):
            group_fields = await coro
            if group_fields:
                accumulated.update(group_fields)
                store.upsert_autofill_map(
                    session_id, job_id=job_id, status="partial", fields=dict(accumulated)
                )

        try:
            gap_report = evaluate_gap_report(session_id, job_id, accumulated)
        except Exception:  # noqa: BLE001
            logger.warning(
                "onboarding.gap_report_eval_failed session=%s", session_id, exc_info=True
            )
            from .gap_check import _evaluate_from_upload_presence

            gap_report = {
                "session_id": session_id,
                "job_id": job_id,
                **_evaluate_from_upload_presence(session_id),
            }
        store.upsert_autofill_map(
            session_id,
            job_id=job_id,
            status="completed",
            fields=accumulated,
            generated=True,
            gap_report=gap_report,
        )
        try:
            from app.features.onboarding.gap_email_delivery import try_deliver_gap_result_email

            try_deliver_gap_result_email(session_id, gap_report)
        except Exception:  # noqa: BLE001
            logger.warning("onboarding.gap_email_pipeline_hook_failed", exc_info=True)
        try:
            from app.features.onboarding.ops_submission_notification import try_queue_admin_review

            try_queue_admin_review(session_id)
        except Exception:  # noqa: BLE001
            logger.warning("onboarding.admin_review_pipeline_hook_failed", exc_info=True)
        store.update_job(
            job_id,
            status="completed",
            progress=100,
            stats={
                "documents": len(docs),
                "fields_filled": len(accumulated),
                "tier": tier,
                "gap_overall": gap_report.get("overall"),
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("onboarding_rag ingestion failed job=%s", job_id)
        store.update_job(job_id, status="failed", error=f"{type(exc).__name__}: {exc}")
        try:
            store.upsert_autofill_map(session_id, job_id=job_id, status="failed", fields={})
        except Exception:  # noqa: BLE001
            pass


async def refresh_single_field(session_id: str, field_key: str) -> Optional[AutofillFieldValue]:
    """Re-extract one field on demand (e.g. user clicked "regenerate")."""
    spec = FIELD_BY_KEY.get(field_key)
    if not spec:
        return None

    # Use ANN if embeddings exist for this session; else fall back to all chunks.
    vec = await embed_query(spec.query)
    retrieved = await asyncio.to_thread(
        vector_store.search, session_id, vec, settings.ONBOARDING_RAG_TOP_K * 2
    )
    if not retrieved:
        retrieved = vector_store.all_chunks(session_id, limit=40)
    if not retrieved:
        return None

    ctx, by_number = _to_context_chunks(retrieved)
    extracted = await extract_group(spec.group, [spec], ctx)
    ext = extracted.get(field_key)
    if ext is None:
        return None
    fv = _build_field_value(spec, ext, by_number)
    store.merge_autofill_fields(session_id, {field_key: fv.model_dump()})
    return fv
