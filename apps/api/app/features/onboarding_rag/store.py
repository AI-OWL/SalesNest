"""
Persistence for ingestion jobs, source documents, and the per-session AutofillMap.

Raw SQL via SQLAlchemy core (matches the repo's migration-driven, model-light style
for net-new feature tables).
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Sequence

from sqlalchemy import text

from app.core.database import get_db_session

from .gap_check import evaluate_gap_report

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# Jobs
# ---------------------------------------------------------------------------
def create_job(session_id: str, unreadable_files: Optional[List[Dict[str, Any]]] = None) -> str:
    job_id = str(uuid.uuid4())
    with get_db_session() as db:
        db.execute(
            text(
                """
                INSERT INTO onboarding_rag_jobs
                    (id, session_id, status, progress, stats, unreadable_files)
                VALUES (:id, :sid, 'pending', 0, '{}', CAST(:unreadable AS jsonb))
                """
            ),
            {
                "id": job_id,
                "sid": session_id,
                "unreadable": json.dumps(unreadable_files or [], default=str),
            },
        )
    return job_id


def append_unreadable_files(job_id: str, files: List[Dict[str, Any]]) -> None:
    if not files:
        return
    with get_db_session() as db:
        db.execute(
            text(
                """
                UPDATE onboarding_rag_jobs
                SET unreadable_files = COALESCE(unreadable_files, '[]'::jsonb) || CAST(:files AS jsonb),
                    updated_at = NOW()
                WHERE id = :id
                """
            ),
            {"id": job_id, "files": json.dumps(files, default=str)},
        )


def update_job(
    job_id: str,
    *,
    status: Optional[str] = None,
    tier: Optional[str] = None,
    progress: Optional[int] = None,
    error: Optional[str] = None,
    stats: Optional[Dict[str, Any]] = None,
) -> None:
    sets: List[str] = ["updated_at = NOW()"]
    params: Dict[str, Any] = {"id": job_id}
    if status is not None:
        sets.append("status = :status")
        params["status"] = status
    if tier is not None:
        sets.append("tier = :tier")
        params["tier"] = tier
    if progress is not None:
        sets.append("progress = :progress")
        params["progress"] = int(progress)
    if error is not None:
        sets.append("error = :error")
        params["error"] = error[:4000]
    if stats is not None:
        sets.append("stats = CAST(:stats AS jsonb)")
        params["stats"] = json.dumps(stats, default=str)

    with get_db_session() as db:
        db.execute(text(f"UPDATE onboarding_rag_jobs SET {', '.join(sets)} WHERE id = :id"), params)


def get_job(job_id: str) -> Optional[Dict[str, Any]]:
    with get_db_session() as db:
        row = (
            db.execute(
                text(
                    """
                SELECT id, session_id, status, tier, progress, error, stats, unreadable_files,
                       created_at, updated_at
                FROM onboarding_rag_jobs WHERE id = :id
                """
                ),
                {"id": job_id},
            )
            .mappings()
            .first()
        )
    if not row:
        return None
    out = dict(row)
    unreadable = out.get("unreadable_files")
    if isinstance(unreadable, str):
        try:
            unreadable = json.loads(unreadable)
        except ValueError:
            unreadable = []
    out["unreadable_files"] = unreadable if isinstance(unreadable, list) else []
    return out


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------
def add_document(
    session_id: str,
    job_id: str,
    *,
    filename: str,
    source_type: str,
    num_pages: int,
    char_count: int,
    extraction_backend: Optional[str],
    metadata: Optional[Dict[str, Any]] = None,
    document_date: Optional[datetime] = None,
) -> str:
    doc_id = str(uuid.uuid4())
    with get_db_session() as db:
        db.execute(
            text(
                """
                INSERT INTO onboarding_rag_documents
                    (id, session_id, job_id, filename, source_type, num_pages, char_count,
                     extraction_backend, metadata, document_date)
                VALUES
                    (:id, :sid, :jid, :fn, :st, :np, :cc, :backend, CAST(:meta AS jsonb),
                     :document_date)
                """
            ),
            {
                "id": doc_id,
                "sid": session_id,
                "jid": job_id,
                "fn": filename,
                "st": source_type,
                "np": int(num_pages),
                "cc": int(char_count),
                "backend": extraction_backend,
                "meta": json.dumps(metadata or {}, default=str),
                "document_date": document_date,
            },
        )
    return doc_id


def list_document_ids_for_replace(
    session_id: str, filename: str, *, source_type: str = "document"
) -> List[str]:
    """Document row ids that a same-name uploaded file would supersede (snapshot before insert)."""
    with get_db_session() as db:
        rows = (
            db.execute(
                text(
                    """
                SELECT id::text AS id
                FROM onboarding_rag_documents
                WHERE session_id = :sid
                  AND filename = :fn
                  AND source_type = :st
                ORDER BY created_at ASC
                """
                ),
                {"sid": session_id, "fn": filename, "st": source_type},
            )
            .mappings()
            .all()
        )
    return [str(r["id"]) for r in rows]


def delete_superseded_documents(
    session_id: str,
    filename: str,
    keep_document_id: str,
    superseded_ids: Sequence[str],
) -> int:
    """Remove prior document rows (chunks cascade). Never deletes keep_document_id or unknown ids."""
    drop = [str(i) for i in superseded_ids if str(i) and str(i) != str(keep_document_id)]
    if not drop:
        return 0
    with get_db_session() as db:
        result = db.execute(
            text(
                """
                DELETE FROM onboarding_rag_documents
                WHERE session_id = :sid
                  AND filename = :fn
                  AND id::text = ANY(:ids)
                  AND id::text <> :keep
                """
            ),
            {"sid": session_id, "fn": filename, "ids": drop, "keep": str(keep_document_id)},
        )
    return int(result.rowcount or 0)


def list_documents(session_id: str) -> List[Dict[str, Any]]:
    with get_db_session() as db:
        rows = (
            db.execute(
                text(
                    """
                SELECT id, filename, source_type, num_pages, char_count, extraction_backend,
                       metadata, document_date
                FROM onboarding_rag_documents WHERE session_id = :sid
                ORDER BY created_at ASC
                """
                ),
                {"sid": session_id},
            )
            .mappings()
            .all()
        )
    out: List[Dict[str, Any]] = []
    for r in rows:
        row = dict(r)
        meta = row.get("metadata")
        if isinstance(meta, str):
            try:
                meta = json.loads(meta)
            except ValueError:
                meta = {}
        if not isinstance(meta, dict):
            meta = {}
        section_id = meta.get("section_id")
        out.append(
            {
                "id": str(row["id"]),
                "filename": row["filename"],
                "source_type": row["source_type"],
                "num_pages": int(row.get("num_pages") or 0),
                "char_count": int(row.get("char_count") or 0),
                "extraction_backend": row.get("extraction_backend"),
                "section_id": str(section_id) if section_id else None,
                "document_date": row.get("document_date"),
            }
        )
    return out


# ---------------------------------------------------------------------------
# Autofill map
# ---------------------------------------------------------------------------
def upsert_autofill_map(
    session_id: str,
    *,
    job_id: Optional[str],
    status: str,
    fields: Dict[str, Any],
    generated: bool = False,
    gap_report: Optional[Dict[str, Any]] = None,
) -> None:
    gap_json = json.dumps(gap_report, default=str) if gap_report is not None else None
    with get_db_session() as db:
        if gap_report is not None:
            db.execute(
                text(
                    """
                INSERT INTO onboarding_rag_autofill_maps
                    (session_id, job_id, status, fields, gap_report, generated_at, updated_at)
                VALUES
                    (:sid, :jid, :status, CAST(:fields AS jsonb), CAST(:gap_report AS jsonb),
                     CASE WHEN :generated THEN NOW() ELSE NULL END, NOW())
                ON CONFLICT (session_id) DO UPDATE SET
                    job_id = EXCLUDED.job_id,
                    status = EXCLUDED.status,
                    fields = EXCLUDED.fields,
                    gap_report = EXCLUDED.gap_report,
                    generated_at = COALESCE(EXCLUDED.generated_at, onboarding_rag_autofill_maps.generated_at),
                    updated_at = NOW()
                """
                ),
                {
                    "sid": session_id,
                    "jid": job_id,
                    "status": status,
                    "fields": json.dumps(fields, default=str),
                    "gap_report": gap_json,
                    "generated": generated,
                },
            )
        else:
            db.execute(
                text(
                    """
                INSERT INTO onboarding_rag_autofill_maps
                    (session_id, job_id, status, fields, generated_at, updated_at)
                VALUES
                    (:sid, :jid, :status, CAST(:fields AS jsonb),
                     CASE WHEN :generated THEN NOW() ELSE NULL END, NOW())
                ON CONFLICT (session_id) DO UPDATE SET
                    job_id = EXCLUDED.job_id,
                    status = EXCLUDED.status,
                    fields = EXCLUDED.fields,
                    generated_at = COALESCE(EXCLUDED.generated_at, onboarding_rag_autofill_maps.generated_at),
                    updated_at = NOW()
                """
                ),
                {
                    "sid": session_id,
                    "jid": job_id,
                    "status": status,
                    "fields": json.dumps(fields, default=str),
                    "generated": generated,
                },
            )


def merge_autofill_fields(session_id: str, new_fields: Dict[str, Any]) -> None:
    """Merge a partial set of fields into an existing map (used for single-field refresh)."""
    existing = get_autofill_map(session_id)
    fields = dict(existing.get("fields") or {}) if existing else {}
    fields.update(new_fields)
    job_id = existing.get("job_id") if existing else None
    gap_report = evaluate_gap_report(session_id, job_id, fields)
    upsert_autofill_map(
        session_id,
        job_id=job_id,
        status="completed",
        fields=fields,
        generated=True,
        gap_report=gap_report,
    )


def get_autofill_map(session_id: str) -> Optional[Dict[str, Any]]:
    with get_db_session() as db:
        row = (
            db.execute(
                text(
                    """
                SELECT session_id, job_id, status, fields, gap_report,
                       gap_email_sent, gap_email_notify, generated_at, updated_at
                FROM onboarding_rag_autofill_maps WHERE session_id = :sid
                """
                ),
                {"sid": session_id},
            )
            .mappings()
            .first()
        )
    if not row:
        return None
    out = dict(row)
    if isinstance(out.get("fields"), str):
        try:
            out["fields"] = json.loads(out["fields"])
        except ValueError:
            out["fields"] = {}
    if isinstance(out.get("gap_report"), str):
        try:
            out["gap_report"] = json.loads(out["gap_report"])
        except ValueError:
            out["gap_report"] = None
    if isinstance(out.get("gap_email_notify"), str):
        try:
            out["gap_email_notify"] = json.loads(out["gap_email_notify"])
        except ValueError:
            out["gap_email_notify"] = None
    return out


def set_gap_email_notify(session_id: str, notify: Dict[str, Any]) -> None:
    with get_db_session() as db:
        db.execute(
            text(
                """
                INSERT INTO onboarding_rag_autofill_maps
                    (session_id, status, fields, gap_email_notify, updated_at)
                VALUES
                    (:sid, 'pending', '{}', CAST(:notify AS jsonb), NOW())
                ON CONFLICT (session_id) DO UPDATE SET
                    gap_email_notify = EXCLUDED.gap_email_notify,
                    updated_at = NOW()
                """
            ),
            {"sid": session_id, "notify": json.dumps(notify, default=str)},
        )


def mark_gap_email_sent(session_id: str, *, sent: bool = True) -> None:
    with get_db_session() as db:
        db.execute(
            text(
                """
                UPDATE onboarding_rag_autofill_maps
                SET gap_email_sent = :sent, updated_at = NOW()
                WHERE session_id = :sid
                """
            ),
            {"sid": session_id, "sent": bool(sent)},
        )


def reset_gap_email_delivery(session_id: str) -> None:
    """Allow a fresh 8a/8b send after re-ingest (gap-resolution loop)."""
    with get_db_session() as db:
        db.execute(
            text(
                """
                UPDATE onboarding_rag_autofill_maps
                SET gap_email_sent = FALSE, updated_at = NOW()
                WHERE session_id = :sid
                """
            ),
            {"sid": session_id},
        )


def get_gap_8b_email_count(session_id: str) -> int:
    row = get_autofill_map(session_id)
    if not row:
        return 0
    notify = row.get("gap_email_notify")
    if not isinstance(notify, dict):
        return 0
    try:
        return max(0, int(notify.get("gap_8b_count") or 0))
    except (TypeError, ValueError):
        return 0


def increment_gap_8b_email_count(session_id: str) -> int:
    """Increment 8b (gaps found) send counter stored in gap_email_notify. Returns new count."""
    row = get_autofill_map(session_id)
    notify = dict(row.get("gap_email_notify") or {}) if row else {}
    try:
        current = max(0, int(notify.get("gap_8b_count") or 0))
    except (TypeError, ValueError):
        current = 0
    notify["gap_8b_count"] = current + 1
    set_gap_email_notify(session_id, notify)
    return notify["gap_8b_count"]
