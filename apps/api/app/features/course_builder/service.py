"""Course builder persistence: drafts, ingest, review, and readiness."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, ProgrammingError

from app.core.database import get_db_session
from app.features.hatch_courses.service import HatchCourseService
from app.models.course_builder import CourseBuilderCourse, CourseBuilderModule, CourseSource
from app.models.hatch_courses import HatchCourse

from .chunking import chunk_text, sha256_bytes, sha256_text
from .embeddings import embed_texts_sync, to_pgvector_literal
from .extract import (
    ALLOWED_SUFFIXES,
    MAX_UPLOAD_BYTES,
    extract_bytes,
    fetch_url_text,
    safe_filename,
)
from .graph import run_generation_graph
from .guardrails import citation_coverage, closed_book_blocked, domain_allowed
from .retrieval import retrieve_or_scan
from .schemas import CourseDraftCreate, CourseDraftUpdate, GroundingConfig, MediaConfig

logger = logging.getLogger(__name__)

STORAGE_ROOT = Path(__file__).resolve().parents[3] / "var" / "course_builder"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_tables() -> None:
    with get_db_session() as db:
        try:
            db.execute(text("SELECT 1 FROM course_builder_courses LIMIT 1"))
        except ProgrammingError as exc:
            raise ValueError(
                "Course builder tables are missing. Apply migrations/course_builder_rag.sql."
            ) from exc


def _draft_out(db, draft: CourseBuilderCourse) -> Dict[str, Any]:
    sources = (
        db.query(CourseSource)
        .filter(
            CourseSource.course_draft_id == draft.id,
            CourseSource.organization_id == draft.organization_id,
        )
        .all()
    )
    indexed = sum(int(src.chunk_count or 0) for src in sources if src.ingestion_status == "ready")
    ready = sum(1 for src in sources if src.ingestion_status == "ready")
    failed = sum(1 for src in sources if src.ingestion_status == "failed")
    course = db.query(HatchCourse).filter(HatchCourse.id == draft.id).first()
    return {
        "id": draft.id,
        "title": course.title if course else (draft.scope_json or {}).get("title") or "Untitled",
        "status": draft.status,
        "grounding_mode": draft.grounding_mode,
        "scope": draft.scope_json or {},
        "media": draft.media_config_json or {},
        "brand": draft.brand_json or {},
        "citation_coverage": float(draft.citation_coverage or 0),
        "indexed_chunk_count": indexed,
        "ready_source_count": ready,
        "failed_source_count": failed,
    }


def create_draft(
    organization_id: UUID, user_id: UUID, payload: CourseDraftCreate
) -> Dict[str, Any]:
    _ensure_tables()
    created = HatchCourseService().create_course(
        organization_id=organization_id,
        created_by=user_id,
        title=payload.title[:255],
        description=payload.goal[:2000],
        idempotent=False,
    )
    course_id = UUID(str(created["id"]))
    scope = payload.model_dump()
    with get_db_session() as db:
        draft = CourseBuilderCourse(
            id=course_id,
            organization_id=organization_id,
            scope_json=scope,
            grounding_mode="hybrid",
            media_config_json=MediaConfig().model_dump(),
            brand_json={},
            status="draft",
            created_by=user_id,
        )
        db.add(draft)
        db.flush()
        return _draft_out(db, draft)


def get_draft(organization_id: UUID, course_id: UUID) -> Dict[str, Any]:
    _ensure_tables()
    with get_db_session() as db:
        draft = (
            db.query(CourseBuilderCourse)
            .filter(
                CourseBuilderCourse.id == course_id,
                CourseBuilderCourse.organization_id == organization_id,
            )
            .first()
        )
        if not draft:
            raise ValueError("Course draft not found")
        return _draft_out(db, draft)


def update_draft(
    organization_id: UUID, course_id: UUID, payload: CourseDraftUpdate
) -> Dict[str, Any]:
    _ensure_tables()
    with get_db_session() as db:
        draft = (
            db.query(CourseBuilderCourse)
            .filter(
                CourseBuilderCourse.id == course_id,
                CourseBuilderCourse.organization_id == organization_id,
            )
            .first()
        )
        if not draft:
            raise ValueError("Course draft not found")
        if payload.scope:
            draft.scope_json = payload.scope.model_dump()
            course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
            if course:
                course.title = payload.scope.title[:255]
                course.goal = payload.scope.goal
        if payload.grounding:
            draft.grounding_mode = payload.grounding.grounding_mode
            media = dict(draft.media_config_json or {})
            media["grounding"] = payload.grounding.model_dump()
            draft.media_config_json = media
        if payload.media:
            media = dict(draft.media_config_json or {})
            media.update(payload.media.model_dump())
            draft.media_config_json = media
            draft.brand_json = {
                "brand_name": payload.media.brand_name,
                "brand_notes": payload.media.brand_notes,
                "visual_style": payload.media.visual_style,
            }
        draft.updated_at = _now()
        db.flush()
        return _draft_out(db, draft)


def list_sources(organization_id: UUID, course_id: UUID) -> List[Dict[str, Any]]:
    _ensure_tables()
    with get_db_session() as db:
        rows = (
            db.query(CourseSource)
            .filter(
                CourseSource.course_draft_id == course_id,
                CourseSource.organization_id == organization_id,
            )
            .order_by(CourseSource.created_at.asc())
            .all()
        )
        return [
            {
                "id": row.id,
                "course_draft_id": row.course_draft_id,
                "source_type": row.source_type,
                "provider": row.provider,
                "title": row.title,
                "mime_type": row.mime_type,
                "ingestion_status": row.ingestion_status,
                "chunk_count": row.chunk_count,
                "checksum": row.checksum,
                "error_message": row.error_message,
            }
            for row in rows
        ]


def _store_chunks(
    db,
    *,
    organization_id: UUID,
    course_id: UUID,
    source: CourseSource,
    text_value: str,
) -> int:
    source.ingestion_status = "chunking"
    db.flush()
    chunks = chunk_text(text_value)
    source.ingestion_status = "embedding"
    db.flush()
    vectors = embed_texts_sync([chunk.content for chunk in chunks]) if chunks else []
    db.execute(text("DELETE FROM document_chunks WHERE source_id = :sid"), {"sid": str(source.id)})
    for chunk, vector in zip(chunks, vectors):
        db.execute(
            text(
                """
                INSERT INTO document_chunks
                    (id, source_id, course_draft_id, organization_id, chunk_index, content, embedding, metadata_json)
                VALUES
                    (:id, :source_id, :draft, :org, :idx, :content, CAST(:embedding AS vector), CAST(:meta AS jsonb))
                """
            ),
            {
                "id": str(uuid4()),
                "source_id": str(source.id),
                "draft": str(course_id),
                "org": str(organization_id),
                "idx": chunk.chunk_index,
                "content": chunk.content,
                "embedding": to_pgvector_literal(vector),
                "meta": __import__("json").dumps(
                    {
                        "source_title": source.title,
                        "section": chunk.section,
                        "locator": chunk.locator,
                        "provider": source.provider,
                    }
                ),
            },
        )
    source.chunk_count = len(chunks)
    source.ingestion_status = "ready" if chunks else "failed"
    if not chunks:
        source.error_message = "No extractable text"
    source.updated_at = _now()
    return len(chunks)


def ingest_upload(
    *,
    organization_id: UUID,
    course_id: UUID,
    filename: str,
    content: bytes,
    mime_type: Optional[str],
) -> Dict[str, Any]:
    _ensure_tables()
    if len(content) > MAX_UPLOAD_BYTES:
        raise ValueError("File exceeds 20 MB")
    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        raise ValueError("Upload a PDF, DOCX, TXT, MD, or CSV file")
    checksum = sha256_bytes(content)
    with get_db_session() as db:
        draft = (
            db.query(CourseBuilderCourse)
            .filter(
                CourseBuilderCourse.id == course_id,
                CourseBuilderCourse.organization_id == organization_id,
            )
            .first()
        )
        if not draft:
            raise ValueError("Course draft not found")
        existing = (
            db.query(CourseSource)
            .filter(CourseSource.course_draft_id == course_id, CourseSource.checksum == checksum)
            .first()
        )
        if existing:
            return {
                "id": existing.id,
                "course_draft_id": existing.course_draft_id,
                "source_type": existing.source_type,
                "provider": existing.provider,
                "title": existing.title,
                "mime_type": existing.mime_type,
                "ingestion_status": existing.ingestion_status,
                "chunk_count": existing.chunk_count,
                "checksum": existing.checksum,
                "error_message": existing.error_message,
                "deduplicated": True,
            }
        STORAGE_ROOT.mkdir(parents=True, exist_ok=True)
        storage_path = STORAGE_ROOT / f"{course_id}_{checksum}{suffix}"
        storage_path.write_bytes(content)
        source = CourseSource(
            course_draft_id=course_id,
            organization_id=organization_id,
            source_type="upload",
            title=safe_filename(filename),
            storage_path=str(storage_path),
            mime_type=mime_type,
            ingestion_status="queued",
            checksum=checksum,
        )
        db.add(source)
        db.flush()
        try:
            extracted = extract_bytes(filename, content)
            _store_chunks(
                db,
                organization_id=organization_id,
                course_id=course_id,
                source=source,
                text_value=extracted,
            )
        except Exception as exc:
            logger.exception("upload ingest failed")
            source.ingestion_status = "failed"
            source.error_message = str(exc)[:400]
        db.flush()
        return {
            "id": source.id,
            "course_draft_id": source.course_draft_id,
            "source_type": source.source_type,
            "provider": source.provider,
            "title": source.title,
            "mime_type": source.mime_type,
            "ingestion_status": source.ingestion_status,
            "chunk_count": source.chunk_count,
            "checksum": source.checksum,
            "error_message": source.error_message,
        }


def ingest_text_source(
    *,
    organization_id: UUID,
    course_id: UUID,
    title: str,
    text_value: str,
    source_type: str,
    provider: Optional[str] = None,
    external_id: Optional[str] = None,
) -> Dict[str, Any]:
    _ensure_tables()
    checksum = sha256_text(f"{title}\n{text_value}")
    with get_db_session() as db:
        existing = (
            db.query(CourseSource)
            .filter(CourseSource.course_draft_id == course_id, CourseSource.checksum == checksum)
            .first()
        )
        if existing:
            return {
                "id": existing.id,
                "course_draft_id": existing.course_draft_id,
                "source_type": existing.source_type,
                "provider": existing.provider,
                "title": existing.title,
                "mime_type": existing.mime_type,
                "ingestion_status": existing.ingestion_status,
                "chunk_count": existing.chunk_count,
                "checksum": existing.checksum,
                "error_message": existing.error_message,
                "deduplicated": True,
            }
        source = CourseSource(
            course_draft_id=course_id,
            organization_id=organization_id,
            source_type=source_type,
            provider=provider,
            external_id=external_id,
            title=title[:240],
            mime_type="text/plain",
            ingestion_status="queued",
            checksum=checksum,
        )
        db.add(source)
        db.flush()
        try:
            _store_chunks(
                db,
                organization_id=organization_id,
                course_id=course_id,
                source=source,
                text_value=text_value,
            )
        except Exception as exc:
            source.ingestion_status = "failed"
            source.error_message = str(exc)[:400]
        db.flush()
        return {
            "id": source.id,
            "course_draft_id": source.course_draft_id,
            "source_type": source.source_type,
            "provider": source.provider,
            "title": source.title,
            "mime_type": source.mime_type,
            "ingestion_status": source.ingestion_status,
            "chunk_count": source.chunk_count,
            "checksum": source.checksum,
            "error_message": source.error_message,
        }


def ingest_url(
    *,
    organization_id: UUID,
    course_id: UUID,
    url: str,
    allowed_domains: List[str],
    blocked_domains: List[str],
) -> Dict[str, Any]:
    if not domain_allowed(url, allowed_domains, blocked_domains):
        raise ValueError("That URL is blocked or not on the allowed domain list")
    text_value, mime = fetch_url_text(url)
    if not text_value.strip():
        raise ValueError("Could not extract text from that URL")
    result = ingest_text_source(
        organization_id=organization_id,
        course_id=course_id,
        title=url,
        text_value=text_value,
        source_type="url",
    )
    result["mime_type"] = mime
    return result


def _grounding_from_draft(draft: CourseBuilderCourse) -> Dict[str, Any]:
    media = draft.media_config_json or {}
    stored = media.get("grounding") if isinstance(media.get("grounding"), dict) else {}
    return GroundingConfig(
        grounding_mode=draft.grounding_mode,  # type: ignore[arg-type]
        allowed_domains=stored.get("allowed_domains") or [],
        blocked_domains=stored.get("blocked_domains") or [],
        recency=stored.get("recency") or "current_year",
        require_citations=stored.get("require_citations", True),
    ).model_dump()


def generate_course(organization_id: UUID, course_id: UUID, progress=None) -> Dict[str, Any]:
    _ensure_tables()
    with get_db_session() as db:
        draft = (
            db.query(CourseBuilderCourse)
            .filter(
                CourseBuilderCourse.id == course_id,
                CourseBuilderCourse.organization_id == organization_id,
            )
            .first()
        )
        if not draft:
            raise ValueError("Course draft not found")
        summary = _draft_out(db, draft)
        if closed_book_blocked(draft.grounding_mode, summary["indexed_chunk_count"]):
            raise ValueError("Closed book needs at least one indexed source before generation")
        draft.status = "generating"
        scope = dict(draft.scope_json or {})
        grounding = _grounding_from_draft(draft)
        media = dict(draft.media_config_json or {})
    state = run_generation_graph(
        organization_id=organization_id,
        course_id=course_id,
        scope=scope,
        grounding=grounding,
        media=media,
        progress=progress,
    )
    modules = state.get("modules") or []
    with get_db_session() as db:
        db.query(CourseBuilderModule).filter(
            CourseBuilderModule.course_id == course_id,
            CourseBuilderModule.organization_id == organization_id,
        ).delete()
        for index, module in enumerate(modules):
            db.add(
                CourseBuilderModule(
                    id=UUID(str(module.get("id") or uuid4())),
                    course_id=course_id,
                    organization_id=organization_id,
                    order_index=index,
                    title=str(module.get("title") or f"Module {index + 1}")[:200],
                    sections_json=module.get("sections") or [],
                    key_talking_points=module.get("key_talking_points") or [],
                    objection_drills=module.get("objection_drills") or [],
                    quiz_items=module.get("quiz_items") or [],
                    citations_json=module.get("citations") or [],
                    approval_status=module.get("approval_status") or "pending",
                    grounding_score=float(module.get("grounding_score") or 0),
                )
            )
        draft = db.query(CourseBuilderCourse).filter(CourseBuilderCourse.id == course_id).first()
        if draft:
            draft.status = "in_review"
            draft.citation_coverage = float(state.get("coverage") or 0)
            draft.updated_at = _now()
        course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
        if course:
            course.blueprint_status = "in_review"
    return {"course_id": str(course_id), "modules": modules, "coverage": state.get("coverage") or 0}


def list_modules(organization_id: UUID, course_id: UUID) -> List[Dict[str, Any]]:
    _ensure_tables()
    with get_db_session() as db:
        rows = (
            db.query(CourseBuilderModule)
            .filter(
                CourseBuilderModule.course_id == course_id,
                CourseBuilderModule.organization_id == organization_id,
            )
            .order_by(CourseBuilderModule.order_index.asc())
            .all()
        )
        return [_module_out(row) for row in rows]


def _module_out(row: CourseBuilderModule) -> Dict[str, Any]:
    return {
        "id": row.id,
        "course_id": row.course_id,
        "order_index": row.order_index,
        "title": row.title,
        "sections": row.sections_json or [],
        "key_talking_points": row.key_talking_points or [],
        "objection_drills": row.objection_drills or [],
        "quiz_items": row.quiz_items or [],
        "citations": row.citations_json or [],
        "approval_status": row.approval_status,
        "grounding_score": float(row.grounding_score or 0),
    }


def update_module(
    organization_id: UUID, course_id: UUID, module_id: UUID, payload: Dict[str, Any]
) -> Dict[str, Any]:
    _ensure_tables()
    with get_db_session() as db:
        row = (
            db.query(CourseBuilderModule)
            .filter(
                CourseBuilderModule.id == module_id,
                CourseBuilderModule.course_id == course_id,
                CourseBuilderModule.organization_id == organization_id,
            )
            .first()
        )
        if not row:
            raise ValueError("Module not found")
        if payload.get("title"):
            row.title = payload["title"]
        if payload.get("sections") is not None:
            row.sections_json = payload["sections"]
        if payload.get("key_talking_points") is not None:
            row.key_talking_points = payload["key_talking_points"]
        if payload.get("objection_drills") is not None:
            row.objection_drills = payload["objection_drills"]
        if payload.get("quiz_items") is not None:
            row.quiz_items = payload["quiz_items"]
        if payload.get("approval_status"):
            row.approval_status = payload["approval_status"]
        row.updated_at = _now()
        db.flush()
        return _module_out(row)


def regenerate_module(
    organization_id: UUID,
    course_id: UUID,
    module_id: UUID,
    extra_queries: Optional[List[str]] = None,
) -> Dict[str, Any]:
    modules = list_modules(organization_id, course_id)
    current = next((item for item in modules if str(item["id"]) == str(module_id)), None)
    if not current:
        raise ValueError("Module not found")
    draft = get_draft(organization_id, course_id)
    query = " ".join([current["title"], *(extra_queries or [])])
    chunks = retrieve_or_scan(
        organization_id=organization_id,
        course_draft_id=course_id,
        query=query,
        grounding_mode=draft["grounding_mode"],
        recency="current_year",
        limit=6,
    )
    from .graph import _fallback_module

    drafted = _fallback_module(
        {
            "id": "mod-regen",
            "title": current["title"],
            "grounding_score": min(100.0, 20.0 * len(chunks)),
        },
        chunks,
        draft.get("scope") or {},
    )
    persist_module_citations(organization_id, course_id, module_id, drafted["citations"])
    updated = update_module(
        organization_id,
        course_id,
        module_id,
        {
            "title": drafted["title"],
            "sections": drafted["sections"],
            "key_talking_points": drafted["key_talking_points"],
            "objection_drills": drafted["objection_drills"],
            "quiz_items": drafted["quiz_items"],
            "approval_status": drafted["approval_status"],
        },
    )
    updated["citations"] = drafted["citations"]
    return updated


def get_chunk(organization_id: UUID, chunk_id: UUID) -> Dict[str, Any]:
    with get_db_session() as db:
        row = db.execute(
            text(
                """
                SELECT id, content, metadata_json
                FROM document_chunks
                WHERE id = :id AND organization_id = :org
                """
            ),
            {"id": str(chunk_id), "org": str(organization_id)},
        ).first()
        if not row:
            raise ValueError("Chunk not found")
        meta = row.metadata_json if isinstance(row.metadata_json, dict) else {}
        return {
            "chunk_id": row.id,
            "source_title": meta.get("source_title") or "Source",
            "quote": (row.content or "")[:280],
            "locator": meta.get("locator") or "",
            "content": row.content,
        }


def persist_module_citations(
    organization_id: UUID, course_id: UUID, module_id: UUID, citations: List[dict]
) -> None:
    with get_db_session() as db:
        row = (
            db.query(CourseBuilderModule)
            .filter(
                CourseBuilderModule.id == module_id,
                CourseBuilderModule.organization_id == organization_id,
                CourseBuilderModule.course_id == course_id,
            )
            .first()
        )
        if row:
            row.citations_json = citations
