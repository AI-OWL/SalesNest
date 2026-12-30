"""
Onboarding RAG autofill — HTTP API.

Unauthenticated like the rest of the onboarding pre-org endpoints; scoped by a
client-generated session_id. The wizard reads the prebuilt AutofillMap (cache),
never triggering LLM work on step navigation.
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
)

from app.config import settings
from app.features.auth.store_access import active_org_id
from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.models.profiles import Profile

from . import store
from .extraction import docling_is_available, requires_docling, supported_extension
from .gap_check import REQUIRED_SECTIONS
from .pipeline import SourceInput, refresh_single_field, run_ingestion
from .quick_answers import QuickAnswerError, parse_quick_answers, quick_answer_source_kwargs
from .schemas import (
    AutofillFieldValue,
    AutofillMapResponse,
    DocumentSummary,
    GapReportResponse,
    IngestResponse,
    JobStatusResponse,
    RefreshFieldRequest,
    SessionDocumentItem,
    SessionDocumentsResponse,
    UnreadableFile,
)

logger = logging.getLogger(__name__)
router = APIRouter()


def _coerce_form_str(value: object) -> Optional[str]:
    """Normalize Form() defaults when the route is invoked directly in unit tests."""
    if value is None or not isinstance(value, str):
        return None
    stripped = value.strip()
    return stripped or None


def _scratch_session_dir(session_id: str) -> Path:
    import tempfile

    base = settings.ONBOARDING_RAG_TEMP_DIR.strip() or tempfile.gettempdir()
    safe = "".join(c for c in session_id if c.isalnum() or c in "-_")[:64] or "session"
    p = Path(base) / "onboarding_rag" / "uploads" / safe
    p.mkdir(parents=True, exist_ok=True)
    return p


def _assert_rag_session_access(user, session_id: str) -> None:
    """Reject cross-org reads of onboarding RAG session documents."""
    sid = (session_id or "").strip()
    if not sid:
        raise HTTPException(status_code=400, detail="session_id is required")

    user_id = str(user.id)
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if not profile:
            raise HTTPException(status_code=403, detail="Not authorized for this session")

        od = dict(profile.onboarding_data or {})
        if str(od.get("rag_session_id") or "").strip() == sid:
            return

        org_id = str(active_org_id(profile, db)) if profile.organization_id else ""
        if org_id:
            row = store.get_autofill_map(sid)
            notify = (row or {}).get("gap_email_notify") or {}
            if str(notify.get("organization_id") or "") == org_id:
                return

    raise HTTPException(status_code=403, detail="Not authorized for this session")


@router.post("/ingest", response_model=IngestResponse)
async def ingest(
    background_tasks: BackgroundTasks,
    session_id: Optional[str] = Form(default=None),
    notes: Optional[str] = Form(default=None),
    website_text: Optional[str] = Form(default=None),
    file_sections: Optional[str] = Form(default=None),
    section_notes: Optional[str] = Form(default=None),
    quick_answers: Optional[str] = Form(default=None),
    files: List[UploadFile] = File(default_factory=list),
) -> IngestResponse:
    """Accept documents (+ optional notes/site text), kick off async extraction, return a job id."""
    if not settings.ONBOARDING_RAG_ENABLED:
        raise HTTPException(status_code=503, detail="Onboarding RAG is disabled")

    session_id = _coerce_form_str(session_id)
    notes = _coerce_form_str(notes)
    website_text = _coerce_form_str(website_text)
    file_sections = _coerce_form_str(file_sections)
    section_notes = _coerce_form_str(section_notes)
    quick_answers = _coerce_form_str(quick_answers)

    sid = session_id or str(uuid.uuid4())

    section_by_filename: Dict[str, str] = {}
    if file_sections:
        try:
            parsed = json.loads(file_sections)
            if isinstance(parsed, dict):
                section_by_filename = {str(k): str(v) for k, v in parsed.items() if k and v}
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid file_sections JSON")

    notes_by_section: Dict[str, str] = {}
    if section_notes:
        try:
            parsed_notes = json.loads(section_notes)
            if isinstance(parsed_notes, dict):
                notes_by_section = {
                    str(k): str(v)
                    for k, v in parsed_notes.items()
                    if k and str(v).strip() and str(k).strip() in REQUIRED_SECTIONS
                }
        except json.JSONDecodeError:
            raise HTTPException(status_code=400, detail="Invalid section_notes JSON")

    try:
        parsed_quick_answers = parse_quick_answers(quick_answers) if quick_answers else []
    except QuickAnswerError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    named_files = [f for f in files if f.filename]
    if named_files and not file_sections:
        raise HTTPException(
            status_code=400,
            detail="file_sections is required when uploading files",
        )

    if len(files) > settings.ONBOARDING_RAG_MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Too many files (max {settings.ONBOARDING_RAG_MAX_FILES}).",
        )

    max_bytes = settings.ONBOARDING_RAG_MAX_UPLOAD_MB * 1024 * 1024
    sources: List[SourceInput] = []
    accepted: List[str] = []
    unreadable: List[UnreadableFile] = []
    docling_ready = docling_is_available()
    dest_dir = _scratch_session_dir(sid)
    submitted_at = datetime.now(timezone.utc)

    for f in files:
        if not f.filename:
            continue
        if not supported_extension(f.filename):
            raise HTTPException(status_code=400, detail=f"Unsupported file type: {f.filename}")
        if requires_docling(f.filename) and not docling_ready:
            safe_name = Path(f.filename).name
            ext = Path(safe_name).suffix.lower()
            unreadable.append(
                UnreadableFile(
                    filename=safe_name,
                    section_id=section_by_filename.get(safe_name),
                    status="unreadable_environment",
                    reason=(
                        f"{ext} files need an additional reader that isn't active in this "
                        "environment"
                    ),
                )
            )
            continue
        contents = await f.read()
        if len(contents) > max_bytes:
            raise HTTPException(
                status_code=400,
                detail=f"{f.filename} exceeds {settings.ONBOARDING_RAG_MAX_UPLOAD_MB}MB limit.",
            )
        safe_name = Path(f.filename).name
        if named_files and safe_name not in section_by_filename:
            raise HTTPException(
                status_code=400,
                detail=f"Missing section mapping for file: {safe_name}",
            )
        dest = dest_dir / safe_name
        dest.write_bytes(contents)
        sources.append(
            SourceInput(
                path=str(dest),
                filename=safe_name,
                source_type="document",
                section_id=section_by_filename.get(safe_name),
            )
        )
        accepted.append(safe_name)

    if website_text:
        sources.append(
            SourceInput(text=website_text, filename="website.txt", source_type="website")
        )
    for section_id, section_text in notes_by_section.items():
        sources.append(
            SourceInput(
                text=section_text,
                filename=f"notes-{section_id}.txt",
                source_type="note",
                section_id=section_id,
                document_date=submitted_at,
            )
        )
    sources.extend(
        SourceInput(**kwargs)
        for kwargs in quick_answer_source_kwargs(parsed_quick_answers, submitted_at)
    )
    if notes:
        sources.append(
            SourceInput(
                text=notes, filename="notes.txt", source_type="note", document_date=submitted_at
            )
        )

    if not sources:
        if unreadable:
            raise HTTPException(
                status_code=422,
                detail={
                    "message": "None of the uploaded files could be read in this environment.",
                    "unreadable_files": [u.model_dump() for u in unreadable],
                },
            )
        raise HTTPException(status_code=400, detail="No documents or text provided to ingest.")

    job_id = store.create_job(sid, unreadable_files=[u.model_dump() for u in unreadable])
    store.reset_gap_email_delivery(sid)
    # Keep previously extracted fields while the new job runs. A gap-fill or retry
    # must not blank answers the earlier documents already grounded.
    prior = store.get_autofill_map(sid) or {}
    prior_fields = prior.get("fields") if isinstance(prior.get("fields"), dict) else {}
    store.upsert_autofill_map(sid, job_id=job_id, status="pending", fields=dict(prior_fields))
    background_tasks.add_task(run_ingestion, job_id, sid, sources)

    return IngestResponse(
        job_id=job_id,
        session_id=sid,
        status="pending",
        accepted_files=accepted,
        unreadable_files=unreadable,
    )


@router.get("/documents", response_model=SessionDocumentsResponse)
def session_documents(
    session_id: str = Query(..., min_length=1, max_length=128),
    user=Depends(get_current_user),
) -> SessionDocumentsResponse:
    """Previously ingested documents for a session (resume upload hydration)."""
    _assert_rag_session_access(user, session_id)
    docs = store.list_documents(session_id)
    return SessionDocumentsResponse(
        session_id=session_id,
        documents=[SessionDocumentItem(**d) for d in docs],
    )


@router.get("/status/{job_id}", response_model=JobStatusResponse)
def job_status(job_id: str) -> JobStatusResponse:
    job = store.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    docs = [
        DocumentSummary(
            filename=d["filename"],
            source_type=d["source_type"],
            num_pages=int(d.get("num_pages") or 0),
            char_count=int(d.get("char_count") or 0),
            extraction_backend=d.get("extraction_backend"),
        )
        for d in store.list_documents(job["session_id"])
    ]
    return JobStatusResponse(
        job_id=str(job["id"]),
        session_id=job["session_id"],
        status=job["status"],
        tier=job.get("tier"),
        progress=int(job.get("progress") or 0),
        error=job.get("error"),
        documents=docs,
        stats=job.get("stats") or {},
        unreadable_files=_parse_unreadable(job.get("unreadable_files")),
    )


def _parse_unreadable(raw: object) -> List[UnreadableFile]:
    out: List[UnreadableFile] = []
    for item in raw if isinstance(raw, list) else []:
        try:
            out.append(UnreadableFile(**item))
        except Exception:  # noqa: BLE001
            logger.warning("onboarding_rag.invalid_unreadable_entry entry=%r", item)
    return out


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
    gap_raw = row.get("gap_report")
    gap_report = None
    if gap_raw:
        try:
            gap_report = GapReportResponse(**gap_raw)
        except Exception:  # noqa: BLE001
            gap_report = None
    return AutofillMapResponse(
        session_id=session_id,
        status=row.get("status") or "pending",
        generated_at=(
            generated_at.isoformat() if hasattr(generated_at, "isoformat") else generated_at
        ),
        fields=fields,
        gap_report=gap_report,
    )


@router.get("/gap-report", response_model=GapReportResponse)
def gap_report(session_id: str = Query(..., min_length=1, max_length=128)) -> GapReportResponse:
    """Section completeness after RAG extraction (for resume badges, gap email, review UI)."""
    row = store.get_autofill_map(session_id)
    if not row or not row.get("gap_report"):
        raise HTTPException(status_code=404, detail="Gap report not available for this session")
    try:
        return GapReportResponse(**row["gap_report"])
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail="Invalid gap report payload") from exc


@router.post("/refresh-gap-report", response_model=GapReportResponse)
def refresh_gap_report(
    session_id: str = Query(..., min_length=1, max_length=128),
    user=Depends(get_current_user),
) -> GapReportResponse:
    """Re-evaluate gap report against persisted Company Information (post review / gap fill)."""
    _assert_rag_session_access(user, session_id)
    user_id = str(user.id)
    org_id: Optional[str] = None
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if profile and profile.organization_id:
            org_id = str(active_org_id(profile, db))
    row = store.get_autofill_map(session_id) or {}
    from .gap_check import evaluate_gap_report

    fields = row.get("fields") if isinstance(row.get("fields"), dict) else None
    gap_report = evaluate_gap_report(
        session_id,
        row.get("job_id"),
        fields,
        organization_id=org_id,
    )
    store.upsert_autofill_map(
        session_id,
        job_id=row.get("job_id"),
        status=str(row.get("status") or "completed"),
        fields=dict(row.get("fields") or {}),
        generated=bool(row.get("generated")),
        gap_report=gap_report,
    )
    return GapReportResponse(**gap_report)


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
