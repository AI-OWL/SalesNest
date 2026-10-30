"""Deal Feed HTTP. Scope is the session. Routes do not compute Cred."""

from __future__ import annotations

import logging
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db, get_db_session
from app.features.auth.context import AuthContext, get_auth_context

from .errors import DealFeedError
from .schemas import (
    AdminReportListOut,
    CreateDropBody,
    CreateReplyBody,
    CredOut,
    CredRulesOut,
    DropOut,
    FeedPageOut,
    FloorBriefOut,
    FollowBody,
    FollowListOut,
    FollowOut,
    HubOut,
    LikeBody,
    LikeOut,
    ModerateBody,
    NewsRefIn,
    NotificationListOut,
    OkOut,
    QueueOut,
    ReactionBody,
    RecognitionAuditOut,
    RecognitionBody,
    RecognitionOut,
    ReplyOut,
    ReplyPageOut,
    ReportBody,
    ReportOut,
    SearchOut,
    ShapeBody,
    ShapeOut,
    ShareBody,
    SharedDropListOut,
    ShareOut,
    ShareQuoteBody,
    SuggestedPeopleOut,
    TeammateListOut,
    ThreadOut,
    TrendsOut,
    UnreadCountOut,
    UploadUrlOut,
    UserProfileOut,
    VisibilityBody,
    VisibilityOut,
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
    news_kind: Optional[Literal["market", "company", "store"]] = None,
    news_id: Optional[UUID] = None,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if (news_kind is None) != (news_id is None):
        raise HTTPException(status_code=400, detail="Send both news_kind and news_id.")
    news_ref = NewsRefIn(kind=news_kind, id=news_id) if news_kind and news_id else None
    return _run(
        lambda: DealFeedService(db).list_drops(
            auth, cursor=cursor, limit=limit, author_id=author_id, view=view, news_ref=news_ref
        )
    )


@router.get("/timeline", response_model=FeedPageOut)
def timeline(
    following_only: bool = False,
    cursor: Optional[str] = None,
    limit: int = Query(default=20, ge=1, le=50),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """The "All" and "Following" tabs. Same service path as /drops, so the dealer scope is shared."""
    view = "tracking" if following_only else "floor"
    return _run(
        lambda: DealFeedService(db).list_drops(
            auth, cursor=cursor, limit=limit, author_id=None, view=view
        )
    )


@router.get("/timeline/for-you", response_model=FeedPageOut)
def timeline_for_you(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """The third tab. Same dealer scope as "All"; only the order differs."""
    return _run(lambda: DealFeedService(db).for_you(auth))


@router.get("/entities/{entity_type}/{entity_id:path}", response_model=HubOut)
def entity_hub(
    entity_type: Literal["company", "domain", "hashtag"],
    entity_id: str,
    cursor: Optional[str] = None,
    limit: int = Query(default=20, ge=1, le=50),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).entity_hub(auth, entity_type, entity_id, cursor, limit))


@router.get("/users/{user_id}/profile", response_model=UserProfileOut)
def user_profile(
    user_id: UUID,
    cursor: Optional[str] = None,
    limit: int = Query(default=20, ge=1, le=50),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).user_profile(auth, user_id, cursor, limit))


@router.get("/notifications", response_model=NotificationListOut)
def list_notifications(
    limit: int = Query(default=50, ge=1, le=100),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).list_notifications(auth, limit))


@router.get("/notifications/unread-count", response_model=UnreadCountOut)
def unread_notifications(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).unread_notifications(auth))


@router.post("/notifications/read-all", status_code=204)
def mark_all_notifications_read(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).mark_all_notifications_read(auth))
    return Response(status_code=204)


@router.post("/notifications/{notif_id}/read", status_code=204)
def mark_notification_read(
    notif_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).mark_notification_read(auth, notif_id))
    return Response(status_code=204)


@router.post("/reports", response_model=ReportOut, status_code=201)
def report_content(
    body: ReportBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).report(auth, body))


@router.get("/admin/reports", response_model=AdminReportListOut)
def admin_reports(
    status: Literal["pending", "reviewed", "actioned"] = "pending",
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Platform admins only. The check lives in the service and ignores every dealer role."""
    return _run(lambda: DealFeedService(db).admin_reports(auth, status))


@router.post("/admin/reports/{report_id}/action", status_code=204)
def action_report(
    report_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).action_report(auth, report_id))
    return Response(status_code=204)


@router.post("/admin/reports/{report_id}/dismiss", status_code=204)
def dismiss_report(
    report_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).dismiss_report(auth, report_id))
    return Response(status_code=204)


@router.get("/search", response_model=SearchOut)
def search_drops(
    q: str = Query(default="", max_length=500),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).search(auth, q))


@router.get("/trends", response_model=TrendsOut)
def trends(
    hours: int = Query(default=48, ge=1, le=168),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).trends(auth, hours))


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


@router.post("/likes", response_model=LikeOut, status_code=201)
def like(
    body: LikeBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).like(auth, body.likeable_type, body.likeable_id))


@router.delete("/likes/{likeable_type}/{likeable_id}", status_code=204)
def unlike(
    likeable_type: Literal["post", "comment"],
    likeable_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).unlike(auth, likeable_type, likeable_id))
    return Response(status_code=204)


@router.post("/shares", response_model=ShareOut, status_code=201)
def share(
    body: ShareBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).share(auth, body.post_id, body.quote_comment))


@router.patch("/shares/{post_id}", response_model=ShareOut)
def update_share_quote(
    post_id: UUID,
    body: ShareQuoteBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).update_share_quote(auth, post_id, body.quote_comment))


@router.delete("/shares/{post_id}", status_code=204)
def unshare(
    post_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).unshare(auth, post_id))
    return Response(status_code=204)


@router.get("/users/{user_id}/shares", response_model=SharedDropListOut)
def user_shares(
    user_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).list_user_shares(auth, user_id))


@router.post("/follows", response_model=FollowOut, status_code=201)
def follow(
    body: FollowBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).follow(auth, body.entity_type, body.entity_id))


@router.delete("/follows/{entity_type}/{entity_id:path}", status_code=204)
def unfollow(
    entity_type: Literal["user", "company", "domain"],
    entity_id: str,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    _run(lambda: DealFeedService(db).unfollow(auth, entity_type, entity_id))
    return Response(status_code=204)


@router.get("/follows", response_model=FollowListOut)
def list_follows(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).list_follows(auth))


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


@router.get("/people/tracked", response_model=TeammateListOut)
def tracked_people(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).tracked_people(auth))


@router.get("/people/suggested", response_model=SuggestedPeopleOut)
def suggested_people(
    limit: int = Query(default=3, ge=1, le=10),
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).suggested_people(auth, limit))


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
    dealership_id: Optional[UUID] = None,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: DealFeedService(db).issue_upload(auth, kind, content_type, dealership_id))


@router.put("/media/{dealership_id}/{name}", response_model=OkOut)
async def upload_media(
    dealership_id: UUID,
    name: str,
    request: Request,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    data = await request.body()
    _run(
        lambda: DealFeedService(db).save_upload(
            auth, dealership_id, name, data, request.headers.get("content-type")
        )
    )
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
