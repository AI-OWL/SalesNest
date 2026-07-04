"""Unified session API — rep review and admin release."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends
from pydantic import BaseModel, Field

from app.call_capture.analysis.coaching_analytics import (
    TEAM_CONTEXT_KEYS,
    average_scores,
    dimension_scores_from_analysis,
)
from app.call_capture.analysis.post_call_worker import PostCallWorker
from app.call_capture.sessions.repository import UnifiedSessionRepository
from app.call_capture.sessions.state_machine import (
    LIVE,
    PENDING_REP_REVIEW,
    PROCESSING,
    RELEASED_TO_ADMIN,
)
from app.database import get_db_session
from app.features.auth.context import AuthContext, require_org
from app.models.profiles import Profile

from .deps import require_session_access, require_session_admin, require_session_owner

router = APIRouter(prefix="/sessions", tags=["call-capture-sessions"])
_repo = UnifiedSessionRepository()
_worker = PostCallWorker()


class TranscriptSegment(BaseModel):
    speaker: str
    text: str
    start_ms: Optional[int] = None
    end_ms: Optional[int] = None
    confidence: Optional[float] = None


class TranscriptCorrection(BaseModel):
    original: str
    corrected: str
    start_ms: Optional[int] = None
    reason: Optional[str] = None


class TacticalCorrection(BaseModel):
    passage: str
    issue: str
    better_approach: str
    start_ms: Optional[int] = None


class UnifiedSessionResponse(BaseModel):
    id: UUID
    sales_rep_id: UUID
    sales_rep_name: Optional[str] = None
    client_name: Optional[str] = None
    channel: str
    provider: Optional[str] = None
    state: str
    raw_transcript: List[dict] = Field(default_factory=list)
    corrected_transcript: List[dict] = Field(default_factory=list)
    transcript_corrections: List[dict] = Field(default_factory=list)
    ai_analysis: Optional[dict] = None
    tactical_corrections: List[dict] = Field(default_factory=list)
    rep_feedback: Optional[str] = None
    meeting_url: Optional[str] = None
    started_at: Optional[str] = None
    ended_at: Optional[str] = None
    released_at: Optional[str] = None
    rep_viewed_at: Optional[str] = None
    flagged_for_1on1: bool = False
    manager_score: Optional[int] = None
    manager_coaching_notes: Optional[str] = None


class ManagerReviewUpdate(BaseModel):
    flagged_for_1on1: Optional[bool] = None
    manager_score: Optional[int] = Field(default=None, ge=0, le=100)
    clear_manager_score: bool = False
    manager_coaching_notes: Optional[str] = None


class TeamDimensionContext(BaseModel):
    key: str
    label: str
    rep_average: Optional[float] = None
    team_average: Optional[float] = None


class CoachingContextResponse(BaseModel):
    team_dimensions: List[TeamDimensionContext]
    team_session_count: int
    rep_session_count: int


_TEAM_LABELS = {
    "discovery": "Discovery quality",
    "objection_handling": "Objection handling",
    "closing": "Closing / next steps",
}


class SessionListResponse(BaseModel):
    sessions: List[UnifiedSessionResponse]


class ReleaseSessionRequest(BaseModel):
    rep_feedback: Optional[str] = None


# Bot may join ~1 min before meeting start — hide calendar-scheduled sessions until near go-time.
_FUTURE_CALL_GRACE = timedelta(minutes=2)


def _is_actionable_for_insights(row) -> bool:
    """Exclude scheduled future meetings (calendar auto-join creates LIVE rows before start)."""
    if row.state != LIVE or not row.started_at:
        return True
    now = datetime.now(timezone.utc)
    started = row.started_at
    if started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    return started <= now + _FUTURE_CALL_GRACE


def _to_response(row, *, sales_rep_name: Optional[str] = None) -> UnifiedSessionResponse:
    return UnifiedSessionResponse(
        id=row.id,
        sales_rep_id=row.sales_rep_id,
        sales_rep_name=sales_rep_name,
        client_name=row.client_name,
        channel=row.channel,
        provider=row.provider,
        state=row.state,
        raw_transcript=list(row.raw_transcript or []),
        corrected_transcript=list(row.corrected_transcript or []),
        transcript_corrections=list(row.transcript_corrections or []),
        ai_analysis=dict(row.ai_analysis) if row.ai_analysis else None,
        tactical_corrections=list(row.tactical_corrections or []),
        rep_feedback=row.rep_feedback,
        meeting_url=row.meeting_url,
        started_at=row.started_at.isoformat() if row.started_at else None,
        ended_at=row.ended_at.isoformat() if row.ended_at else None,
        released_at=row.released_at.isoformat() if row.released_at else None,
        rep_viewed_at=row.rep_viewed_at.isoformat() if row.rep_viewed_at else None,
        flagged_for_1on1=bool(row.flagged_for_1on1),
        manager_score=row.manager_score,
        manager_coaching_notes=row.manager_coaching_notes,
    )


def _rep_names_for_rows(rows) -> dict:
    rep_ids = {row.sales_rep_id for row in rows}
    if not rep_ids:
        return {}
    with get_db_session() as db:
        profiles = (
            db.query(Profile.id, Profile.full_name).filter(Profile.id.in_(list(rep_ids))).all()
        )
    return {pid: (name or None) for pid, name in profiles}


def _responses_for_rows(rows) -> List[UnifiedSessionResponse]:
    names = _rep_names_for_rows(rows)
    return [_to_response(r, sales_rep_name=names.get(r.sales_rep_id)) for r in rows]


def _visible_pending_rows(rows):
    return [
        r for r in rows if (r.state != LIVE or r.recall_bot_id) and _is_actionable_for_insights(r)
    ]


@router.get("", response_model=SessionListResponse)
async def list_my_sessions(auth: AuthContext = Depends(require_org())):
    if auth.is_admin:
        rows = _repo.list_for_org(
            organization_id=auth.org_id,
            states=[PENDING_REP_REVIEW, RELEASED_TO_ADMIN],
            limit=100,
        )
    else:
        rows = _repo.list_for_rep(sales_rep_id=auth.user_id)
    return SessionListResponse(sessions=_responses_for_rows(rows))


@router.get("/pending-review", response_model=SessionListResponse)
async def list_pending_review(auth: AuthContext = Depends(require_org())):
    if auth.is_admin:
        rows = _repo.list_for_org(
            organization_id=auth.org_id,
            states=[LIVE, PROCESSING, PENDING_REP_REVIEW, RELEASED_TO_ADMIN],
            limit=100,
        )
    else:
        rows = _repo.list_for_rep(
            sales_rep_id=auth.user_id,
            states=[LIVE, PROCESSING, PENDING_REP_REVIEW],
            limit=50,
        )
    visible = _visible_pending_rows(rows)
    return SessionListResponse(sessions=_responses_for_rows(visible))


@router.get("/{session_id}", response_model=UnifiedSessionResponse)
async def get_session(
    session_id: UUID,
    ctx=Depends(require_session_access),
):
    auth, row = ctx
    if row.sales_rep_id == auth.user_id and not auth.is_admin:
        _repo.mark_rep_viewed(session_id, sales_rep_id=auth.user_id)
        row = _repo.get(session_id) or row
    names = _rep_names_for_rows([row])
    return _to_response(row, sales_rep_name=names.get(row.sales_rep_id))


@router.post("/{session_id}/mark-viewed", response_model=UnifiedSessionResponse)
async def mark_session_viewed(
    session_id: UUID,
    ctx=Depends(require_session_owner),
):
    _, row = ctx
    updated = _repo.mark_rep_viewed(session_id, sales_rep_id=row.sales_rep_id) or row
    names = _rep_names_for_rows([updated])
    return _to_response(updated, sales_rep_name=names.get(updated.sales_rep_id))


@router.patch("/{session_id}/manager-review", response_model=UnifiedSessionResponse)
async def update_manager_review(
    session_id: UUID,
    body: ManagerReviewUpdate,
    ctx=Depends(require_session_admin),
):
    auth, row = ctx
    prior_notes = row.manager_coaching_notes
    updated = _repo.update_manager_review(
        session_id,
        organization_id=auth.org_id,
        flagged_for_1on1=body.flagged_for_1on1,
        manager_score=body.manager_score,
        manager_coaching_notes=body.manager_coaching_notes,
        clear_manager_score=body.clear_manager_score,
    )
    if not updated:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Session not found")

    if body.manager_coaching_notes is not None:
        new_notes = (body.manager_coaching_notes or "").strip()
        old_notes = (prior_notes or "").strip()
        if new_notes and new_notes != old_notes:
            try:
                from app.database import get_db_session
                from app.models.profiles import Profile
                from hatch.notifications.rep_inbox import notify_rep_manager_feedback

                with get_db_session() as db:
                    rep = (
                        db.query(Profile).filter(Profile.id == updated.sales_rep_id).first()
                    )
                    manager = db.query(Profile).filter(Profile.id == auth.user_id).first()
                    if rep:
                        notify_rep_manager_feedback(
                            db,
                            rep_profile=rep,
                            session_id=str(session_id),
                            channel=updated.channel,
                            client_name=updated.client_name,
                            notes=new_notes,
                            manager_name=(
                                manager.full_name if manager and manager.full_name else None
                            ),
                        )
                        db.commit()
            except Exception:
                import logging

                logging.getLogger(__name__).exception(
                    "Failed to notify rep of manager feedback session=%s", session_id
                )

    names = _rep_names_for_rows([updated])
    return _to_response(updated, sales_rep_name=names.get(updated.sales_rep_id))


@router.get("/{session_id}/coaching-context", response_model=CoachingContextResponse)
async def get_coaching_context(
    session_id: UUID,
    ctx=Depends(require_session_admin),
):
    auth, row = ctx
    since = datetime.now(timezone.utc) - timedelta(days=30)
    org_rows = _repo.list_for_org_since(organization_id=auth.org_id, since=since)
    rep_rows = [r for r in org_rows if r.sales_rep_id == row.sales_rep_id]

    def row_dicts(rows):
        return [{"ai_analysis": r.ai_analysis} for r in rows if r.ai_analysis]

    org_dicts = row_dicts(org_rows)
    rep_dicts = row_dicts(rep_rows)

    team_dimensions: List[TeamDimensionContext] = []
    for key in TEAM_CONTEXT_KEYS:
        team_dimensions.append(
            TeamDimensionContext(
                key=key,
                label=_TEAM_LABELS.get(key, key),
                rep_average=average_scores(rep_dicts, key=key),
                team_average=average_scores(org_dicts, key=key),
            )
        )

    return CoachingContextResponse(
        team_dimensions=team_dimensions,
        team_session_count=len(org_dicts),
        rep_session_count=len(rep_dicts),
    )


@router.post("/{session_id}/release", response_model=UnifiedSessionResponse)
async def release_session(
    session_id: UUID,
    body: ReleaseSessionRequest,
    ctx=Depends(require_session_owner),
):
    _, row = ctx
    if row.state != PENDING_REP_REVIEW:
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail=f"Cannot release from state {row.state}")
    updated = _repo.release_to_admin(
        session_id,
        sales_rep_id=ctx[0].user_id,
        rep_feedback=body.rep_feedback,
    )
    return _to_response(updated)


@router.post("/{session_id}/reprocess")
async def reprocess_session(
    session_id: UUID,
    background_tasks: BackgroundTasks,
    ctx=Depends(require_session_owner),
):
    background_tasks.add_task(_worker.run, session_id)
    return {"ok": True, "status": "processing"}
