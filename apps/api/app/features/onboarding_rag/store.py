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
from typing import Any, Dict, List, Optional

from sqlalchemy import text

from app.core.database import get_db_session

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# Jobs
# ---------------------------------------------------------------------------
def create_job(session_id: str) -> str:
    job_id = str(uuid.uuid4())
    with get_db_session() as db:
        db.execute(
            text(
                """
                INSERT INTO onboarding_rag_jobs (id, session_id, status, progress, stats)
                VALUES (:id, :sid, 'pending', 0, '{}')
                """
            ),
            {"id": job_id, "sid": session_id},
        )
    return job_id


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
                SELECT id, session_id, status, tier, progress, error, stats, created_at, updated_at
                FROM onboarding_rag_jobs WHERE id = :id
                """
                ),
                {"id": job_id},
            )
            .mappings()
            .first()
        )
    return dict(row) if row else None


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
) -> str:
    doc_id = str(uuid.uuid4())
    with get_db_session() as db:
        db.execute(
            text(
                """
                INSERT INTO onboarding_rag_documents
                    (id, session_id, job_id, filename, source_type, num_pages, char_count,
                     extraction_backend, metadata)
                VALUES
                    (:id, :sid, :jid, :fn, :st, :np, :cc, :backend, CAST(:meta AS jsonb))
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
            },
        )
    return doc_id


def list_documents(session_id: str) -> List[Dict[str, Any]]:
    with get_db_session() as db:
        rows = (
            db.execute(
                text(
                    """
                SELECT filename, source_type, num_pages, char_count, extraction_backend
                FROM onboarding_rag_documents WHERE session_id = :sid
                ORDER BY created_at ASC
                """
                ),
                {"sid": session_id},
            )
            .mappings()
            .all()
        )
    return [dict(r) for r in rows]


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
) -> None:
    with get_db_session() as db:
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
    upsert_autofill_map(
        session_id, job_id=job_id, status="completed", fields=fields, generated=True
    )


def get_autofill_map(session_id: str) -> Optional[Dict[str, Any]]:
    with get_db_session() as db:
        row = (
            db.execute(
                text(
                    """
                SELECT session_id, job_id, status, fields, generated_at, updated_at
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
    return out
