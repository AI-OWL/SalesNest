"""Practice Desk HTTP. Mounted at /api/practice-desk. Live/historical mode is decided server-side."""

from __future__ import annotations

import inspect
import io
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from pydantic import ValidationError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db, get_db_session
from app.features.auth.context import AuthContext, get_auth_context
from app.features.open_house.errors import OpenHouseError
from app.features.open_house.schemas import PracticeOut

from . import schemas
from .errors import PracticeDeskError
from .extraction import PAGE_BREAK
from .ingestion import IngestionRouter, SessionInput
from .service import PracticeDeskService, stale_notifier

logger = logging.getLogger(__name__)

router = APIRouter()

_MAX_UPLOAD_BYTES = 15 * 1024 * 1024


async def _run(fn):
    # Service methods use a sync SQLAlchemy Session; calling them on the event loop
    # stalls every request (and /health) on this single-worker API.
    try:
        result = await run_in_threadpool(fn)
        if inspect.isawaitable(result):
            return await result
        return result
    except PracticeDeskError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except OpenHouseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc.errors()[0].get("msg"))) from exc


async def run_ingestion(session_id: UUID, payload: SessionInput) -> None:
    try:
        with get_db_session() as db:
            service = PracticeDeskService(db)
            await IngestionRouter(
                service.repo, service.open_house, notify_stale=stale_notifier
            ).run(session_id, payload)
    except Exception:
        logger.exception("practice desk ingestion job crashed session=%s", session_id)


def _extract_upload_text(name: str, content: bytes, content_type: str) -> str:
    lower = name.lower()
    if lower.endswith(".pdf") or content_type == "application/pdf":
        try:
            from pypdf import PdfReader

            pages = [page.extract_text() or "" for page in PdfReader(io.BytesIO(content)).pages]
            return PAGE_BREAK.join(pages).strip()
        except Exception:
            logger.warning("practice desk pdf read failed name=%s", name)
            return ""
    if lower.endswith((".txt", ".md", ".csv")) or content_type.startswith("text/"):
        return content.decode("utf-8", errors="ignore").strip()
    from app.features.hatch_admin.doc_extract import extract_text

    return (extract_text(name, content, content_type) or "").strip()


# Sessions ----------------------------------------------------------------------


@router.post("/practice-sessions", response_model=schemas.SessionOut, status_code=201)
async def create_practice_session(
    body: schemas.SessionInputBody,
    background: BackgroundTasks,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    service = PracticeDeskService(db)
    out = await _run(lambda: service.create_session(auth, body))
    background.add_task(run_ingestion, out.id, service.ingestion_payload(body))
    return out


@router.post("/practice-sessions/{session_id}/inputs", response_model=schemas.SessionOut)
async def add_session_input(
    session_id: UUID,
    body: schemas.SessionInputBody,
    background: BackgroundTasks,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    service = PracticeDeskService(db)
    out = await _run(lambda: service.add_input(auth, session_id, body))
    background.add_task(run_ingestion, out.id, service.ingestion_payload(body))
    return out


@router.get("/practice-sessions", response_model=schemas.LibraryOut)
async def list_practice_sessions(
    folder_id: Optional[UUID] = None,
    search: Optional[str] = Query(default=None, max_length=120),
    archived: bool = False,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(
        lambda: PracticeDeskService(db).library(
            auth, folder_id=folder_id, search=search, archived=archived
        )
    )


@router.get("/practice-sessions/{session_id}", response_model=schemas.SessionDetailOut)
async def get_practice_session(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).detail(auth, session_id))


@router.patch("/practice-sessions/{session_id}", response_model=schemas.SessionOut)
async def patch_practice_session(
    session_id: UUID,
    body: schemas.PatchSessionBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).patch(auth, session_id, body))


@router.delete("/practice-sessions/{session_id}", response_model=schemas.SessionOut)
async def archive_practice_session(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).archive(auth, session_id))


@router.post("/practice-sessions/{session_id}/restore", response_model=schemas.SessionOut)
async def restore_practice_session(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).restore(auth, session_id))


@router.post("/practice-sessions/{session_id}/share", response_model=schemas.ShareOut)
async def share_practice_session(
    session_id: UUID,
    body: schemas.ShareBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).share(auth, session_id, body))


@router.post("/practice-sessions/{session_id}/fork", response_model=schemas.SessionOut)
async def fork_practice_session(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).fork(auth, session_id))


@router.post(
    "/practice-sessions/{session_id}/assign", response_model=schemas.AssignmentOut, status_code=201
)
async def assign_practice_session(
    session_id: UUID,
    body: schemas.AssignBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).assign(auth, session_id, body))


# Stage panels ------------------------------------------------------------------


@router.get("/practice-sessions/{session_id}/facts", response_model=schemas.FactsOut)
async def session_facts(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).facts(auth, session_id))


@router.post("/practice-sessions/{session_id}/verify", response_model=schemas.DeskVerifyOut)
async def session_verify(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).verify(auth, session_id))


@router.post("/practice-sessions/{session_id}/acknowledge-stale", response_model=schemas.SessionOut)
async def session_acknowledge_stale(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).acknowledge_stale(auth, session_id))


@router.get("/practice-sessions/{session_id}/brief", response_model=schemas.DeskBriefOut)
async def session_brief(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).brief(auth, session_id))


@router.post(
    "/practice-sessions/{session_id}/brief/regenerate", response_model=schemas.DeskBriefOut
)
async def session_brief_regenerate(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).brief(auth, session_id, regenerate=True))


@router.get("/practice-sessions/{session_id}/scenarios", response_model=schemas.DeskScenariosOut)
async def session_scenarios(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).scenarios(auth, session_id))


@router.post(
    "/practice-sessions/{session_id}/voice-session", response_model=PracticeOut, status_code=201
)
async def session_voice(
    session_id: UUID,
    body: schemas.VoiceSessionBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).voice_session(auth, session_id, body))


@router.get("/practice-sessions/{session_id}/history", response_model=schemas.HistoryOut)
async def session_history(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).history(auth, session_id))


@router.post(
    "/practice-sessions/{session_id}/history/{training_id}/score",
    response_model=schemas.DeskScoreOut,
)
async def session_score(
    session_id: UUID,
    training_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).score(auth, session_id, training_id))


# Folders and files ---------------------------------------------------------------


@router.post("/folders", response_model=schemas.FolderOut, status_code=201)
async def create_folder(
    body: schemas.FolderBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).create_folder(auth, body))


@router.patch("/folders/{folder_id}", response_model=schemas.FolderOut)
async def rename_folder(
    folder_id: UUID,
    body: schemas.FolderBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).rename_folder(auth, folder_id, body))


@router.delete("/folders/{folder_id}", status_code=204)
async def delete_folder(
    folder_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    await _run(lambda: PracticeDeskService(db).delete_folder(auth, folder_id))


@router.post("/files", response_model=schemas.FileOut, status_code=201)
async def upload_file(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    content = await file.read()
    if len(content) > _MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="That file is too large. Keep it under 15 MB.")
    name = file.filename or "upload"
    text = _extract_upload_text(name, content, file.content_type or "")
    return await _run(
        lambda: PracticeDeskService(db).upload_file(auth, name, text, file.content_type or "")
    )


# Assignments and groups ------------------------------------------------------------


@router.get("/assignments", response_model=schemas.AssignmentListOut)
async def list_assignments(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).assignments(auth))


@router.get("/assignments/{assignment_id}", response_model=schemas.AssignmentOut)
async def get_assignment(
    assignment_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).assignment_detail(auth, assignment_id))


@router.get("/rep-groups", response_model=schemas.GroupListOut)
async def list_groups(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).groups(auth))


@router.post("/rep-groups", response_model=schemas.GroupOut, status_code=201)
async def create_group(
    body: schemas.GroupBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).create_group(auth, body))


@router.put("/rep-groups/{group_id}/members", response_model=schemas.GroupOut)
async def set_group_members(
    group_id: UUID,
    body: schemas.GroupMembersBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).set_group_members(auth, group_id, body))


@router.post("/sweep")
async def sweep(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return await _run(lambda: PracticeDeskService(db).sweep(auth))
