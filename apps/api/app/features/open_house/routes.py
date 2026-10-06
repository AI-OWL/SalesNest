"""Open House HTTP. Live practice is decided in the service, not by the client."""

from __future__ import annotations

import inspect
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context

from .consent import ConsentRequired
from .errors import OpenHouseError
from .research import research_brief
from .schemas import (
    AdminOverrideBody,
    BriefOut,
    CreateListingBody,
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


async def _run(fn):
    try:
        result = fn()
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
    return await _run(lambda: OpenHouseService(db).get_brief(auth, listing_id, event_ready=event_ready))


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


@router.post("/listings/{listing_id}/visitor-notes/{note_id}/next-step", response_model=NextStepOut, status_code=201)
async def request_next_step(
    listing_id: UUID,
    note_id: UUID,
    body: NextStepBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).request_next_step(auth, listing_id, note_id, body))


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
        raise HTTPException(status_code=422, detail="Could not read that file. Use a PDF, Word document, or text file.")
    return {"file_name": name, "text": text[:12_000]}


@router.post("/desk/research", response_model=ResearchOut)
async def desk_research(
    body: ResearchBody,
    auth: AuthContext = Depends(get_auth_context),
):
    _ = auth.user_id
    try:
        return await research_brief(body.prompt, body.link, body.domain, body.file_text, body.file_name)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/recheck-due")
async def recheck_due(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: OpenHouseService(db).recheck_due(auth))
