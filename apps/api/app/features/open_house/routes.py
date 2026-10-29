"""Open House HTTP. Live practice is decided in the service, not by the client."""

from __future__ import annotations

import inspect
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context

from . import desk_practice, desk_rag, desk_state
from .consent import ConsentRequired
from .errors import OpenHouseError
from .research import research_brief
from .schemas import (
    AdminOverrideBody,
    BriefOut,
    CreateListingBody,
    DeskFileListOut,
    DeskFileOut,
    DeskPracticeBody,
    DeskPracticeOut,
    DeskPracticeResultOut,
    DeskScenarioBody,
    DeskScenarioOut,
    FactBody,
    ListingListOut,
    ListingOut,
    NextStepBody,
    NextStepOut,
    PracticeBody,
    PracticeOut,
    ResearchBody,
    ResearchOut,
    ScenarioListOut,
    ScoreOut,
    SessionListOut,
    VerificationOut,
    VisitorNoteBody,
    VisitorNoteListOut,
    VisitorNoteOut,
)
from .service import OpenHouseService

router = APIRouter()

_MAX_UPLOAD_BYTES = 20 * 1024 * 1024


async def _run(fn):
    # Service methods use a sync SQLAlchemy Session; calling them on the event loop
    # stalls every request (and /health) on this single-worker API.
    try:
        result = await run_in_threadpool(fn)
        if inspect.isawaitable(result):
            return await result
        return result
    except OpenHouseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except ConsentRequired as exc:
        raise HTTPException(status_code=409, detail=exc.detail) from exc


@router.post("/listings", response_model=VerificationOut, status_code=201)
async def create_listing(
    body: CreateListingBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).create_listing(auth, body))


@router.get("/listings", response_model=ListingListOut)
async def list_listings(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).list_listings(auth))


@router.get("/listings/{listing_id}", response_model=ListingOut)
async def get_listing(
    listing_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).get_listing(auth, listing_id))


@router.get("/listings/{listing_id}/verify", response_model=VerificationOut)
async def verify_listing(
    listing_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).verify(auth, listing_id))


@router.post("/listings/{listing_id}/facts", response_model=ListingOut)
async def add_fact(
    listing_id: UUID,
    body: FactBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).add_fact(auth, listing_id, body))


@router.post("/listings/{listing_id}/admin-override", response_model=VerificationOut)
async def admin_override(
    listing_id: UUID,
    body: AdminOverrideBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).admin_override(auth, listing_id, body))


@router.get("/listings/{listing_id}/brief", response_model=BriefOut)
async def get_brief(
    listing_id: UUID,
    event_ready: bool = Query(default=True),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(
        lambda: OpenHouseService(db).get_brief(auth, listing_id, event_ready=event_ready)
    )


@router.post("/listings/{listing_id}/brief/regenerate", response_model=BriefOut)
async def regenerate_brief(
    listing_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).regenerate_brief(auth, listing_id))


@router.get("/listings/{listing_id}/scenarios", response_model=ScenarioListOut)
async def list_scenarios(
    listing_id: UUID,
    archetype: Optional[str] = None,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).scenarios(auth, listing_id, archetype))


@router.get("/listings/{listing_id}/sessions", response_model=SessionListOut)
async def list_sessions(
    listing_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).list_sessions(auth, listing_id))


@router.post("/listings/{listing_id}/visitor-notes", response_model=VisitorNoteOut, status_code=201)
async def add_visitor_note(
    listing_id: UUID,
    body: VisitorNoteBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).add_visitor_note(auth, listing_id, body))


@router.get("/listings/{listing_id}/visitor-notes", response_model=VisitorNoteListOut)
async def list_visitor_notes(
    listing_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).list_visitor_notes(auth, listing_id))


@router.post(
    "/listings/{listing_id}/visitor-notes/{note_id}/next-step",
    response_model=NextStepOut,
    status_code=201,
)
async def request_next_step(
    listing_id: UUID,
    note_id: UUID,
    body: NextStepBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(
        lambda: OpenHouseService(db).request_next_step(auth, listing_id, note_id, body)
    )


@router.post("/practice-sessions", response_model=PracticeOut, status_code=201)
async def start_practice(
    body: PracticeBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).start_practice(auth, body))


@router.post("/practice-sessions/{session_id}/score", response_model=ScoreOut)
async def score_practice(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).score_session(auth, session_id))


@router.post("/desk/extract")
async def desk_extract(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_auth_context),
):
    _ = auth.user_id
    from app.features.hatch_admin.doc_extract import extract_text

    content = await file.read()
    name = file.filename or "upload"
    text = extract_text(name, content, file.content_type or "") or ""
    if not text and name.lower().endswith((".txt", ".md", ".csv")):
        text = content.decode("utf-8", errors="ignore")
    text = text.strip()
    if not text:
        raise HTTPException(
            status_code=422,
            detail="Could not read that file. Use a PDF, Word document, or text file.",
        )
    return {"file_name": name, "text": text[:12_000]}


def _read_upload(name: str, content: bytes, content_type: str) -> str:
    from app.features.hatch_admin.doc_extract import extract_text

    text = extract_text(name, content, content_type) or ""
    if not text and name.lower().endswith((".txt", ".md", ".csv")):
        text = content.decode("utf-8", errors="ignore")
    return text.strip()


@router.post("/desk/files", response_model=DeskFileOut, status_code=201)
async def desk_upload_file(
    file: UploadFile = File(...),
    scope_kind: str = Form(...),
    scope_id: str = Form(...),
    auth: AuthContext = Depends(get_auth_context),
):
    content = await file.read()
    if len(content) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413, detail="That file is over 20 MB. Split it or upload a smaller copy."
        )
    name = (file.filename or "upload")[:160]
    text = _read_upload(name, content, file.content_type or "")
    if not text:
        raise HTTPException(
            status_code=422,
            detail="Could not read that file. Use a PDF, Word document, or text file.",
        )
    try:
        return await desk_rag.index_file(
            auth.user_id, auth.org_id, scope_kind, scope_id, name, text
        )
    except desk_rag.DeskFileError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/desk/files", response_model=DeskFileListOut)
async def desk_list_files(
    scope_kind: str = Query(...),
    scope_id: str = Query(...),
    auth: AuthContext = Depends(get_auth_context),
):
    try:
        return {"files": desk_rag.list_files(auth.user_id, scope_kind, scope_id)}
    except desk_rag.DeskFileError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/desk/files/{document_id}", status_code=204)
async def desk_delete_file(
    document_id: UUID,
    scope_kind: str = Query(...),
    scope_id: str = Query(...),
    auth: AuthContext = Depends(get_auth_context),
):
    try:
        desk_rag.delete_file(auth.user_id, scope_kind, scope_id, str(document_id))
    except desk_rag.DeskFileError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/desk/scopes/{scope_kind}/{scope_id}", status_code=204)
async def desk_delete_scope(
    scope_kind: str,
    scope_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    try:
        desk_rag.delete_scope(auth.user_id, scope_kind, scope_id)
    except desk_rag.DeskFileError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


class DeskStateBody(BaseModel):
    state: dict[str, Any]


@router.get("/desk/state")
async def desk_get_state(auth: AuthContext = Depends(get_auth_context)):
    state, updated_at = await run_in_threadpool(desk_state.load_state, auth.user_id)
    return {"state": state, "updated_at": updated_at}


@router.put("/desk/state")
async def desk_put_state(body: DeskStateBody, auth: AuthContext = Depends(get_auth_context)):
    try:
        updated_at = await run_in_threadpool(desk_state.save_state, auth.user_id, body.state)
    except desk_state.DeskStateError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return {"updated_at": updated_at}


@router.post("/desk/research", response_model=ResearchOut)
async def desk_research(
    body: ResearchBody,
    auth: AuthContext = Depends(get_auth_context),
):
    file_text, file_name = body.file_text, body.file_name
    scopes = [("chat", body.chat_id), ("library", body.library_id)]
    if body.chat_id or body.library_id:
        try:
            retrieved, files = await desk_rag.retrieve(
                auth.user_id, auth.org_id, scopes, "\n".join([body.prompt, body.link])
            )
        except desk_rag.DeskFileError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if retrieved:
            file_text = "\n\n".join(part for part in [retrieved, file_text] if part)
            file_name = ", ".join(files)[:160] or file_name
    try:
        return await research_brief(body.prompt, body.link, body.domain, file_text, file_name)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _desk_error(exc: desk_practice.DeskPracticeError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.detail)


@router.post("/desk/practice", response_model=DeskPracticeOut, status_code=201)
async def desk_start_practice(
    body: DeskPracticeBody,
    auth: AuthContext = Depends(get_auth_context),
):
    try:
        return await desk_practice.start_desk_practice(
            auth.user_id, auth.org_id, body.brief, body.call_direction
        )
    except desk_practice.DeskPracticeError as exc:
        raise _desk_error(exc) from exc


@router.get("/desk/practice/{session_id}", response_model=DeskPracticeResultOut)
async def desk_practice_result(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
):
    try:
        return await run_in_threadpool(desk_practice.practice_result, auth.user_id, session_id)
    except desk_practice.DeskPracticeError as exc:
        raise _desk_error(exc) from exc


@router.post("/desk/scenarios", response_model=DeskScenarioOut, status_code=201)
async def desk_save_scenario(
    body: DeskScenarioBody,
    auth: AuthContext = Depends(get_auth_context),
):
    try:
        return await desk_practice.save_desk_scenario(
            user_id=auth.user_id,
            org_id=auth.org_id,
            is_manager=auth.is_admin or auth.is_owner,
            brief=body.brief,
            assignee_ids=body.assignee_ids,
        )
    except desk_practice.DeskPracticeError as exc:
        raise _desk_error(exc) from exc


@router.post("/recheck-due")
async def recheck_due(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).recheck_due(auth))
