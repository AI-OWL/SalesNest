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
from datetime import datetime, timezone
from typing import Dict, List, Mapping, Optional, Sequence, Tuple

from app.config import settings

from . import conflict_store, store, vector_store
from .chunking import Chunk, chunk_document
from .conflict_check import conflicts_from_fields, detect_field_conflict
from .document_sections import (
    chunk_sources_for_value,
    extract_document_sections,
    value_supported_by_context,
)
from .embeddings import embed_query, embed_texts
from .extraction import ExtractedDocument, approx_token_count, extract_document, text_to_document
from .extractor_llm import ContextChunk, ExtractedField, extract_group
from .field_registry import FIELD_BY_KEY, FieldSpec, freshness_topic, groups
from .freshness_check import parse_timestamp
from .gap_check import _has_value, evaluate_gap_report
from .retrieval import (
    CORPUS_SCAN_LIMIT,
    GROUP_CONTEXT_LIMIT,
    merge_retrieved,
    rank_chunks_for_queries,
)
from .schemas import AutofillFieldValue, AutofillSource, ConflictCandidate

# filename -> the document's own date (None when undeterminable)
DocumentDates = Mapping[str, Optional[datetime]]

logger = logging.getLogger(__name__)

_SUGGEST_FLOOR = 0.45


@dataclass
class SourceInput:
    path: Optional[str] = None
    filename: str = ""
    source_type: str = "document"
    text: Optional[str] = None  # for note / pre-scraped website inputs
    section_id: Optional[str] = None  # upload tab id (company, product, …)
    # Text sources only: admin-typed notes are dated at submission; scraped sites are None.
    document_date: Optional[datetime] = None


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


async def _extract_all(
    sources: Sequence[SourceInput],
) -> Tuple[List[ExtractedDocument], List[dict]]:
    """Returns (readable documents, uploaded files that produced no text)."""

    async def one(src: SourceInput) -> Optional[ExtractedDocument]:
        if src.text is not None:
            return text_to_document(
                src.filename or "notes", src.text, src.source_type, src.document_date
            )
        if not src.path:
            return None
        return await asyncio.to_thread(extract_document, src.path)

    results = await asyncio.gather(*(one(s) for s in sources))
    docs: List[ExtractedDocument] = []
    failed: List[dict] = []
    for src, doc in zip(sources, results):
        if doc and doc.pages:
            docs.append(doc)
        elif src.path:
            failed.append(
                {
                    "filename": src.filename,
                    "section_id": src.section_id,
                    "status": "read_failed",
                    "reason": "We couldn't pull any text from this file.",
                }
            )
    return docs, failed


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


def _chunk_key(hit: object) -> tuple:
    return (
        getattr(hit, "filename", None),
        getattr(hit, "chunk_index", None),
        getattr(hit, "page_no", None),
    )


async def _retrieve_for_group(session_id: str, specs: Sequence[FieldSpec], tier: str):
    """Return the chunks most likely to answer this field group.

    Every tier ranks the session corpus by the group's queries. Small sessions
    skip embeddings; larger sessions also take pgvector neighbors. Ranking
    matters because the extractor prompt cannot hold an entire playbook, and a
    prefix of the first pages used to hide objections, pricing, and process.
    """
    queries = [spec.query for spec in specs]
    limit = max(settings.ONBOARDING_RAG_TOP_K * 3, GROUP_CONTEXT_LIMIT)
    corpus = await asyncio.to_thread(vector_store.all_chunks, session_id, CORPUS_SCAN_LIMIT)
    keyword_hits = rank_chunks_for_queries(corpus, queries, limit=limit)
    if tier == "small":
        return keyword_hits or list(corpus)[:limit]

    top_k = settings.ONBOARDING_RAG_TOP_K
    query_vecs = await embed_texts(queries)

    seen: Dict[tuple, object] = {}
    for vec in query_vecs:
        for hit in await asyncio.to_thread(vector_store.search, session_id, vec, top_k):
            key = _chunk_key(hit)
            prev = seen.get(key)
            if prev is None or hit.distance < prev.distance:
                seen[key] = hit
    ordered = sorted(seen.values(), key=lambda h: h.distance)
    merged = merge_retrieved(ordered, keyword_hits, limit=limit)
    return merged or keyword_hits


def field_source_date(source_dates: Sequence[Optional[datetime]]) -> Optional[datetime]:
    """Oldest cited source date; unknown if nothing is cited or any cited source is undated.

    Conservative on purpose: the value may have come from the undated source, so the
    field must not be reported as fresh on the strength of a different, dated source.
    """
    if not source_dates or any(d is None for d in source_dates):
        return None
    return min(d for d in source_dates if d is not None)


def _build_field_value(
    spec: FieldSpec,
    ext: ExtractedField,
    by_number: Dict[int, object],
    document_dates: Optional[DocumentDates] = None,
    extracted_at: Optional[datetime] = None,
) -> AutofillFieldValue:
    dates = document_dates or {}
    value = _normalize_value(spec, ext.value)
    policy = _policy(spec, value, ext.confidence)
    sources: List[AutofillSource] = []
    cited_dates: List[Optional[datetime]] = []
    seen_src = set()
    seen_files = set()
    for num in ext.source_numbers:
        r = by_number.get(num)
        if not r:
            continue
        doc_date = dates.get(r.filename)
        if r.filename not in seen_files:
            seen_files.add(r.filename)
            cited_dates.append(doc_date)
        key = (r.filename, r.page_no)
        if key in seen_src:
            continue
        seen_src.add(key)
        sources.append(
            AutofillSource(
                filename=r.filename,
                page=r.page_no,
                source_type=r.source_type,
                document_date=doc_date.isoformat() if doc_date else None,
            )
        )
    source_date = field_source_date(cited_dates)
    return AutofillFieldValue(
        field_key=spec.key,
        step_key=spec.step_key,
        question_key=spec.question_key,
        group=spec.group,
        value=value,
        confidence=round(ext.confidence, 3),
        autofill=policy,
        sources=sources,
        extracted_at=(extracted_at or datetime.now(timezone.utc)).isoformat(),
        source_document_date=source_date.isoformat() if source_date else None,
        freshness_topic=freshness_topic(spec.key),
    )


def _as_conflict(
    spec: FieldSpec, fv: AutofillFieldValue, candidates: List[ConflictCandidate]
) -> AutofillFieldValue:
    """Conflicted fields carry no value, so no auto-fill path can pick a candidate."""
    sources: List[AutofillSource] = []
    seen = set()
    for cand in candidates:
        for src in cand.sources:
            if (src.filename, src.page) not in seen:
                seen.add((src.filename, src.page))
                sources.append(src)
    return fv.model_copy(
        update={
            "value": [] if spec.kind == "list" else "",
            "autofill": "conflict",
            "conflict_candidates": candidates,
            "sources": sources,
            "source_document_date": None,
        }
    )


def _field_payload(
    spec: FieldSpec,
    ext: ExtractedField,
    by_number: Dict[int, object],
    document_dates: Optional[DocumentDates] = None,
    extracted_at: Optional[datetime] = None,
) -> Optional[dict]:
    fv = _build_field_value(spec, ext, by_number, document_dates, extracted_at)
    candidates = detect_field_conflict(spec, ext, by_number, document_dates)
    if candidates:
        return _as_conflict(spec, fv, candidates).model_dump()
    if fv.autofill == "skip":
        return None
    cited = "\n".join(
        str(getattr(by_number[num], "content_text", "") or "")
        for num in ext.source_numbers
        if num in by_number
    )
    context = cited or "\n".join(
        str(getattr(chunk, "content_text", "") or "") for chunk in by_number.values()
    )
    if not value_supported_by_context(fv.value, context):
        logger.info("onboarding_rag dropped ungrounded field=%s", spec.key)
        return None
    return fv.model_dump()


def _apply_conflict_state(
    session_id: str, fields: Dict[str, dict], evaluated_keys: Sequence[str]
) -> Dict[str, dict]:
    """Persist this run's conflicts and keep earlier human resolutions in the map.

    On failure the conflicted fields stay valueless, which is the safe direction.
    """
    from app.core.database import get_db_session

    from .gap_check import _resolve_organization_id

    try:
        org_id = _resolve_organization_id(session_id)
        with get_db_session() as db:
            resolved = conflict_store.sync_session_conflicts(
                db,
                session_id,
                conflicts_from_fields(fields),
                evaluated_keys,
                organization_id=org_id,
            )
    except Exception:  # noqa: BLE001
        logger.warning("onboarding.conflict_sync_failed session=%s", session_id, exc_info=True)
        return fields

    out = dict(fields)
    for key, value in resolved.items():
        spec = FIELD_BY_KEY.get(key)
        if spec is None:
            continue
        base = (
            out.get(key)
            or AutofillFieldValue(
                field_key=spec.key,
                step_key=spec.step_key,
                question_key=spec.question_key,
                group=spec.group,
                freshness_topic=freshness_topic(spec.key),
            ).model_dump()
        )
        out[key] = conflict_store.human_resolved_field(base, value)
    return out


def _persist_org_field_meta_if_bound(session_id: str, fields: Dict[str, dict]) -> None:
    """After onboarding, a re-ingest must also refresh the org's field metadata."""
    from .field_meta import persist_org_field_meta
    from .gap_check import _resolve_organization_id

    org_id = _resolve_organization_id(session_id)
    if org_id:
        persist_org_field_meta(org_id, fields, rag_session_id=session_id)


async def run_ingestion(job_id: str, session_id: str, sources: Sequence[SourceInput]) -> None:
    """Full pipeline. Updates job + autofill map as it progresses. Never raises to caller."""
    try:
        store.update_job(job_id, status="extracting", progress=10)
        docs, read_failures = await _extract_all(sources)
        if read_failures:
            store.append_unreadable_files(job_id, read_failures)
        document_dates: Dict[str, Optional[datetime]] = {d.filename: d.document_date for d in docs}
        extracted_at = datetime.now(timezone.utc)
        if not docs:
            store.update_job(
                job_id, status="failed", error="No readable text extracted from sources."
            )
            kept = (store.get_autofill_map(session_id) or {}).get("fields") or {}
            store.upsert_autofill_map(
                session_id,
                job_id=job_id,
                status="failed",
                fields=kept if isinstance(kept, dict) else {},
            )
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
        # Replacing the same filename keeps retries from stacking duplicate chunks.
        try:
            store.replace_documents_named(session_id, [d.filename for d in docs if d.filename])
        except Exception:  # noqa: BLE001
            logger.warning(
                "onboarding.replace_documents_failed session=%s", session_id, exc_info=True
            )
        try:
            chunk_offset = int(store.next_chunk_index(session_id))
        except Exception:  # noqa: BLE001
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
                document_date=doc.document_date,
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
        prior_map = store.get_autofill_map(session_id) or {}
        prior_fields = prior_map.get("fields") if isinstance(prior_map.get("fields"), dict) else {}
        accumulated: Dict[str, dict] = dict(prior_fields)
        store.upsert_autofill_map(
            session_id, job_id=job_id, status="partial", fields=dict(accumulated)
        )
        evaluated_keys: List[str] = []

        async def do_group(
            group_name: str, specs: List[FieldSpec]
        ) -> Tuple[Dict[str, dict], List[str]]:
            retrieved = await _retrieve_for_group(session_id, specs, tier)
            ctx, by_number = _to_context_chunks(retrieved)
            extracted = await extract_group(group_name, specs, ctx)
            out: Dict[str, dict] = {}
            for spec in specs:
                ext = extracted.get(spec.key)
                if ext is None:
                    continue
                payload = _field_payload(spec, ext, by_number, document_dates, extracted_at)
                if payload is not None:
                    out[spec.key] = payload
            return out, [spec.key for spec in specs if spec.key in extracted]

        tasks = [do_group(name, specs) for name, specs in group_specs.items()]
        for coro in asyncio.as_completed(tasks):
            group_fields, group_evaluated = await coro
            evaluated_keys.extend(group_evaluated)
            if group_fields:
                accumulated.update(group_fields)
                store.upsert_autofill_map(
                    session_id, job_id=job_id, status="partial", fields=dict(accumulated)
                )

        # Second pass: required answers the first window missed, searched again
        # against the same corpus with only the empty fields.
        missing_specs = [
            spec for spec in FIELD_BY_KEY.values() if not _has_value(accumulated.get(spec.key))
        ]
        if missing_specs:
            missing_groups: Dict[str, List[FieldSpec]] = {}
            for spec in missing_specs:
                missing_groups.setdefault(spec.group, []).append(spec)

            async def refill(group_name: str, specs: List[FieldSpec]):
                retrieved = await _retrieve_for_group(session_id, specs, tier)
                ctx, by_number = _to_context_chunks(retrieved)
                extracted = await extract_group(group_name, specs, ctx)
                return specs, extracted, by_number

            refill_tasks = [
                refill(group_name, specs) for group_name, specs in missing_groups.items()
            ]
            for specs, extracted, by_number in await asyncio.gather(*refill_tasks):
                for spec in specs:
                    ext = extracted.get(spec.key)
                    if ext is None or _has_value(accumulated.get(spec.key)):
                        continue
                    payload = _field_payload(spec, ext, by_number, document_dates, extracted_at)
                    if payload is not None:
                        accumulated[spec.key] = payload
                        evaluated_keys.append(spec.key)
            store.upsert_autofill_map(
                session_id, job_id=job_id, status="partial", fields=dict(accumulated)
            )

        # Labeled playbook sections are copied from the document when the model
        # left the field empty. The copied span has to appear in the corpus.
        try:
            corpus = await asyncio.to_thread(vector_store.all_chunks, session_id, CORPUS_SCAN_LIMIT)
        except Exception:  # noqa: BLE001
            corpus = []
        corpus_text = "\n\n".join(str(getattr(chunk, "content_text", "") or "") for chunk in corpus)
        sections = extract_document_sections(corpus_text)
        for field_key, section_text in sections.items():
            spec = FIELD_BY_KEY.get(field_key)
            if spec is None or _has_value(accumulated.get(field_key)):
                continue
            if not value_supported_by_context(section_text, corpus_text, min_ratio=0.9):
                continue
            hits = chunk_sources_for_value(corpus, section_text)
            sources = []
            seen = set()
            for hit in hits:
                key = (getattr(hit, "filename", None), getattr(hit, "page_no", None))
                if key in seen:
                    continue
                seen.add(key)
                sources.append(
                    AutofillSource(
                        filename=str(getattr(hit, "filename", "") or "upload"),
                        page=getattr(hit, "page_no", None),
                        source_type=str(getattr(hit, "source_type", "") or "document"),
                    )
                )
            value = _normalize_value(spec, section_text)
            accumulated[field_key] = AutofillFieldValue(
                field_key=spec.key,
                step_key=spec.step_key,
                question_key=spec.question_key,
                group=spec.group,
                value=value,
                confidence=0.93,
                autofill="auto_apply",
                sources=sources,
                extracted_at=extracted_at.isoformat(),
                freshness_topic=freshness_topic(spec.key),
            ).model_dump()
            evaluated_keys.append(field_key)
        if sections:
            store.upsert_autofill_map(
                session_id, job_id=job_id, status="partial", fields=dict(accumulated)
            )

        accumulated = _apply_conflict_state(session_id, accumulated, evaluated_keys)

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
            _persist_org_field_meta_if_bound(session_id, accumulated)
        except Exception:  # noqa: BLE001
            logger.warning(
                "onboarding.field_meta_persist_failed session=%s", session_id, exc_info=True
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
                "unreadable_files": len(read_failures),
                "conflicts": len(conflicts_from_fields(accumulated)),
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("onboarding_rag ingestion failed job=%s", job_id)
        store.update_job(job_id, status="failed", error=f"{type(exc).__name__}: {exc}")
        try:
            kept = (store.get_autofill_map(session_id) or {}).get("fields") or {}
            store.upsert_autofill_map(
                session_id,
                job_id=job_id,
                status="failed",
                fields=kept if isinstance(kept, dict) else {},
            )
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
    corpus = vector_store.all_chunks(session_id, limit=CORPUS_SCAN_LIMIT)
    keyword_hits = rank_chunks_for_queries(corpus, [spec.query], limit=GROUP_CONTEXT_LIMIT)
    retrieved = merge_retrieved(retrieved, keyword_hits, limit=GROUP_CONTEXT_LIMIT)
    if not retrieved:
        retrieved = corpus[:40]
    if not retrieved:
        return None

    ctx, by_number = _to_context_chunks(retrieved)
    extracted = await extract_group(spec.group, [spec], ctx)
    ext = extracted.get(field_key)
    if ext is None:
        return None
    document_dates = {
        d["filename"]: parse_timestamp(d.get("document_date"))
        for d in store.list_documents(session_id)
    }
    payload = _field_payload(spec, ext, by_number, document_dates)
    if payload is None:
        payload = _build_field_value(spec, ext, by_number, document_dates).model_dump()
    merged = _apply_conflict_state(session_id, {field_key: payload}, [field_key])
    payload = merged.get(field_key, payload)
    store.merge_autofill_fields(session_id, {field_key: payload})
    try:
        _persist_org_field_meta_if_bound(session_id, {field_key: payload})
    except Exception:  # noqa: BLE001
        logger.warning("onboarding.field_meta_persist_failed session=%s", session_id, exc_info=True)
    return AutofillFieldValue(**payload)
