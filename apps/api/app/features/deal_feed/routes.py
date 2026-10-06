"""Deal Feed HTTP. Scope is the session. Routes do not compute Cred."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from fastapi import HTTPException
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db, get_db_session
from app.features.auth.context import AuthContext, get_auth_context

from .errors import DealFeedError
from .schemas import (
    CreateDropBody,
    CreateReplyBody,
    CredOut,
    CredRulesOut,
    FeedPageOut,
    FloorBriefOut,
    ModerateBody,
    OkOut,
    QueueOut,
    ReactionBody,
    ShapeBody,
    ShapeOut,
    RecognitionAuditOut,
    RecognitionBody,
    RecognitionOut,
    ReplyOut,
    ReplyPageOut,
    TeammateListOut,
    ThreadOut,
    UploadUrlOut,
    VisibilityBody,
    VisibilityOut,
    DropOut,
)
from .service import DealFeedService

logger = logging.getLogger(__name__)
router = APIRouter()


def _run(fn):
    try:
        return fn()
    except DealFeedError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


def _classify_drop(post_id: UUID) -> None:
    try:
        with get_db_session() as db:
            DealFeedService(db).apply_text_classification(post_id)
    except Exception:
        logger.exception("deal feed drop classification failed")


def _classify_reply(comment_id: UUID) -> None:
    try:
        with get_db_session() as db:
            DealFeedService(db).apply_reply_classification(comment_id)
    except Exception:
        logger.exception("deal feed reply classification failed")


@router.post("/drops", response_model=DropOut, status_code=201)
def create_drop(
    body: CreateDropBody,
    background: BackgroundTasks,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    drop = _run(lambda: DealFeedService(db).create_drop(auth, body))
    background.add_task(_classify_drop, drop.id)
    return drop


@router.get("/drops", response_model=FeedPageOut)
def list_drops(
    cursor: Optional[str] = None,
    limit: int = Query(default=20, ge=1, le=50),
    author_id: Optional[UUID] = None,
    view: str = Query(default="floor", regex="^(floor|mine|reacted|tracking|saved)$"),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(
        lambda: DealFeedService(db).list_drops(
            auth, cursor=cursor, limit=limit, author_id=author_id, view=view
        )
    )


@router.get("/drops/{drop_id}", response_model=ThreadOut)
def get_drop(
    drop_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).get_thread(auth, drop_id))


@router.post("/drops/{drop_id}/replies", response_model=ReplyOut, status_code=201)
def create_reply(
    drop_id: UUID,
    body: CreateReplyBody,
    background: BackgroundTasks,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    reply = _run(lambda: DealFeedService(db).add_reply(auth, drop_id, body))
    background.add_task(_classify_reply, reply.id)
    return reply


@router.get("/drops/{drop_id}/replies", response_model=ReplyPageOut)
def list_replies(
    drop_id: UUID,
    cursor: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=100),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).list_replies(auth, drop_id, cursor, limit))


@router.post("/drops/{drop_id}/reactions", response_model=DropOut)
def add_reaction(
    drop_id: UUID,
    body: ReactionBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).add_reaction(auth, drop_id, body.reaction_type))


@router.delete("/drops/{drop_id}/reactions/{reaction_type}", response_model=DropOut)
def remove_reaction(
    drop_id: UUID,
    reaction_type: str,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if reaction_type not in ("fire", "clutch", "learned", "like", "save"):
        raise HTTPException(status_code=400, detail="That mark is not on the floor.")
    return _run(lambda: DealFeedService(db).remove_reaction(auth, drop_id, reaction_type))


@router.delete("/drops/{drop_id}", response_model=OkOut)
def delete_drop(
    drop_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).delete_drop(auth, drop_id))
    return OkOut()


@router.delete("/drops/{drop_id}/replies/{reply_id}", response_model=OkOut)
def delete_reply(
    drop_id: UUID,
    reply_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).delete_reply(auth, drop_id, reply_id))
    return OkOut()


@router.post("/users/{user_id}/track", response_model=OkOut)
def track_user(
    user_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).track(auth, user_id))
    return OkOut()


@router.delete("/users/{user_id}/track", response_model=OkOut)
def untrack_user(
    user_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).untrack(auth, user_id))
    return OkOut()


@router.get("/users/{user_id}/cred", response_model=CredOut)
def user_cred(
    user_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).cred_for(auth, user_id))


@router.get("/users/{user_id}", response_model=CredOut)
def user_floor(
    user_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).cred_for(auth, user_id))


@router.post("/recognitions", response_model=RecognitionOut, status_code=201)
def create_recognition(
    body: RecognitionBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).give_recognition(auth, body))


@router.get("/recognitions", response_model=RecognitionAuditOut)
def list_recognitions(
    dealership_id: Optional[UUID] = None,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).list_recognitions(auth, dealership_id))


@router.get("/cred-rules", response_model=CredRulesOut)
def cred_rules(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).cred_rules(auth))


@router.post("/shape", response_model=ShapeOut)
def shape_drop(
    body: ShapeBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).shape_drop(auth, body.raw_text))


@router.get("/brief", response_model=FloorBriefOut)
def floor_brief(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).floor_brief(auth))


@router.get("/people", response_model=TeammateListOut)
def search_people(
    q: str = Query(default="", max_length=80),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).search_people(auth, q))


@router.get("/teammates", response_model=TeammateListOut)
def teammates(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).teammates(auth))


@router.get("/upload-url", response_model=UploadUrlOut)
def upload_url(
    kind: str = Query(regex="^(image|video)$"),
    content_type: str = Query(min_length=3, max_length=80),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).issue_upload(auth, kind, content_type))


@router.put("/media/{dealership_id}/{name}", response_model=OkOut)
async def upload_media(
    dealership_id: UUID,
    name: str,
    request: Request,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    data = await request.body()
    _run(lambda: DealFeedService(db).save_upload(auth, dealership_id, name, data, request.headers.get("content-type")))
    return OkOut()


@router.get("/media/{dealership_id}/{name}")
def read_media(
    dealership_id: UUID,
    name: str,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    path, media_type, blob = _run(lambda: DealFeedService(db).open_media(auth, dealership_id, name))
    if path is not None:
        return FileResponse(path, media_type=media_type)
    return Response(content=blob, media_type=media_type)


@router.get("/moderation", response_model=QueueOut)
def moderation_queue(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).moderation_queue(auth))


@router.post("/moderation/{target_type}/{target_id}", response_model=OkOut)
def moderate(
    target_type: str,
    target_id: UUID,
    body: ModerateBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).moderate(auth, target_type, target_id, body))
    return OkOut()


@router.get("/visibility", response_model=VisibilityOut)
def get_visibility(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).visibility(auth))


@router.patch("/visibility", response_model=VisibilityOut)
def set_visibility(
    body: VisibilityBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).set_visibility(auth, body.enabled))
