"""
Onboarding RAG autofill — HTTP API.

Unauthenticated like the rest of the onboarding pre-org endpoints; scoped by a
client-generated session_id. The wizard reads the prebuilt AutofillMap (cache),
never triggering LLM work on step navigation.
"""

from __future__ import annotations

import logging
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, UploadFile

from app.config import settings

from . import store
from .extraction import supported_extension
from .pipeline import SourceInput, refresh_single_field, run_ingestion
from .schemas import (
    AutofillFieldValue,
    AutofillMapResponse,
    DocumentSummary,
    IngestResponse,
    JobStatusResponse,
    RefreshFieldRequest,
)

logger = logging.getLogger(__name__)
router = APIRouter()


def _scratch_session_dir(session_id: str) -> Path:
    import tempfile

    base = settings.ONBOARDING_RAG_TEMP_DIR.strip() or tempfile.gettempdir()
    safe = "".join(c for c in session_id if c.isalnum() or c in "-_")[:64] or "session"
    p = Path(base) / "onboarding_rag" / "uploads" / safe
    p.mkdir(parents=True, exist_ok=True)
    return p


@router.post("/ingest", response_model=IngestResponse)
async def ingest(
    background_tasks: BackgroundTasks,
    session_id: Optional[str] = Form(default=None),
    notes: Optional[str] = Form(default=None),
    website_text: Optional[str] = Form(default=None),
    files: List[UploadFile] = File(default_factory=list),
) -> IngestResponse:
    """Accept documents (+ optional notes/site text), kick off async extraction, return a job id."""
    if not settings.ONBOARDING_RAG_ENABLED:
        raise HTTPException(status_code=503, detail="Onboarding RAG is disabled")

    sid = (session_id or "").strip() or str(uuid.uuid4())

    if len(files) > settings.ONBOARDING_RAG_MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Too many files (max {settings.ONBOARDING_RAG_MAX_FILES}).",
        )

    max_bytes = settings.ONBOARDING_RAG_MAX_UPLOAD_MB * 1024 * 1024
    sources: List[SourceInput] = []
    accepted: List[str] = []
    dest_dir = _scratch_session_dir(sid)

    for f in files:
        if not f.filename:
            continue
        if not supported_extension(f.filename):
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {f.filename}")
        contents = await f.read()
        if len(contents) > max_bytes:
            raise HTTPException(
                status_code=400,
                detail=f"{f.filename} exceeds {settings.ONBOARDING_RAG_MAX_UPLOAD_MB}MB limit.",
            )
        safe_name = Path(f.filename).name
        dest = dest_dir / safe_name
        dest.write_bytes(contents)
        sources.append(SourceInput(path=str(dest), filename=safe_name, source_type="document"))
        accepted.append(safe_name)

    if website_text and website_text.strip():
        sources.append(
            SourceInput(text=website_text, filename="website.txt", source_type="website")
        )
    if notes and notes.strip():
        sources.append(SourceInput(text=notes, filename="notes.txt", source_type="note"))

    if not sources:
        raise HTTPException(status_code=400, detail="No documents or text provided to ingest.")

    job_id = store.create_job(sid)
    store.upsert_autofill_map(sid, job_id=job_id, status="pending", fields={})
    background_tasks.add_task(run_ingestion, job_id, sid, sources)

    return IngestResponse(job_id=job_id, session_id=sid, status="pending", accepted_files=accepted)


@router.get("/status/{job_id}", response_model=JobStatusResponse)
def job_status(job_id: str) -> JobStatusResponse:
    job = store.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    docs = [DocumentSummary(**d) for d in store.list_documents(job["session_id"])]
    return JobStatusResponse(
        job_id=str(job["id"]),
        session_id=job["session_id"],
        status=job["status"],
        tier=job.get("tier"),
        progress=int(job.get("progress") or 0),
        error=job.get("error"),
        documents=docs,
        stats=job.get("stats") or {},
    )


@router.get("/autofill-map", response_model=AutofillMapResponse)
def autofill_map(session_id: str = Query(..., min_length=1, max_length=128)) -> AutofillMapResponse:
    """Wizard reads this (cache). Returns whatever is ready, even mid-pipeline (partial)."""
    row = store.get_autofill_map(session_id)
    if not row:
        return AutofillMapResponse(session_id=session_id, status="pending", fields={})

    fields_raw = row.get("fields") or {}
    fields = {}
    for key, payload in fields_raw.items():
        try:
            fields[key] = AutofillFieldValue(**payload)
        except Exception:  # noqa: BLE001
            continue
    generated_at = row.get("generated_at")
    return AutofillMapResponse(
        session_id=session_id,
        status=row.get("status") or "pending",
        generated_at=(
            generated_at.isoformat() if hasattr(generated_at, "isoformat") else generated_at
        ),
        fields=fields,
    )


@router.post("/refresh-field", response_model=AutofillFieldValue)
async def refresh_field(body: RefreshFieldRequest) -> AutofillFieldValue:
    result = await refresh_single_field(body.session_id, body.field_key)
    if result is None:
        raise HTTPException(status_code=404, detail="No value could be extracted for this field.")
    return result


@router.delete("/session/{session_id}")
def delete_session(session_id: str) -> dict:
    """Purge a session's chunks (jobs/docs/map cascade or are left as audit)."""
    from . import vector_store

    vector_store.delete_session(session_id)
    return {"success": True}
