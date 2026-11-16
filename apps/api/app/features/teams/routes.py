"""Teams HTTP routes — mounted at /api/teams."""

from __future__ import annotations

import hmac
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.features.auth import AuthContext, require_admin, require_org

from . import ai as teams_ai
from . import suggestions as suggestions_mod
from .schemas import (
    AdminTeamDetailOut,
    AssignmentCreateIn,
    AssignmentPatchIn,
    MembersAddIn,
    ParseFilterRequest,
    ParseFilterResponse,
    PickerRepsResponse,
    PickerResolveRequest,
    PickerResolveResponse,
    RepPickerFilters,
    SuggestionsResponse,
    TeamAssignmentOut,
    TeamCreateIn,
    TeamListItemOut,
    TeamPatchIn,
    TeamPerformanceOut,
)
from .service import TeamConflict, TeamForbidden, TeamNotFound, TeamsService, TeamValidationError

logger = logging.getLogger(__name__)
router = APIRouter()
internal_router = APIRouter()


def _ensure_enabled() -> None:
    if not settings.TEAMS_FEATURE_ENABLED:
        raise HTTPException(status_code=404, detail="Not found")


def _map_error(exc: Exception) -> HTTPException:
    if isinstance(exc, TeamNotFound):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, TeamConflict):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, TeamValidationError):
        return HTTPException(status_code=422, detail=str(exc))
    if isinstance(exc, TeamForbidden):
        return HTTPException(status_code=403, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


@router.get("/picker/reps", response_model=PickerRepsResponse)
def picker_reps(
    search: Optional[str] = None,
    sort: str = Query("name"),
    sort_dir: str = Query("asc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    practice_hours_min: Optional[float] = None,
    practice_hours_max: Optional[float] = None,
    modules_completed_min: Optional[int] = None,
    modules_completed_max: Optional[int] = None,
    scenarios_practiced_min: Optional[int] = None,
    scenarios_practiced_max: Optional[int] = None,
    overall_pct_min: Optional[float] = None,
    overall_pct_max: Optional[float] = None,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    filters = RepPickerFilters(
        search=search,
        practice_hours_min=practice_hours_min,
        practice_hours_max=practice_hours_max,
        modules_completed_min=modules_completed_min,
        modules_completed_max=modules_completed_max,
        scenarios_practiced_min=scenarios_practiced_min,
        scenarios_practiced_max=scenarios_practiced_max,
        overall_pct_min=overall_pct_min,
        overall_pct_max=overall_pct_max,
    )
    try:
        return TeamsService().list_picker(
            auth.org_id,
            auth.role,
            filters,
            sort=sort,
            sort_dir=sort_dir,
            page=page,
            page_size=page_size,
        )
    except Exception as exc:
        raise _map_error(exc) from exc


@router.post("/picker/resolve", response_model=PickerResolveResponse)
def picker_resolve(
    payload: PickerResolveRequest,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        return TeamsService().resolve_picker(auth.org_id, auth.role, payload)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.post("/suggestions", response_model=SuggestionsResponse)
async def suggestions(auth: AuthContext = Depends(require_admin())):
    _ensure_enabled()
    from app.core.database import get_db_session

    def _build_groups():
        with get_db_session() as db:
            return suggestions_mod.build_deterministic_groups(db, auth.org_id)

    groups = await run_in_threadpool(_build_groups)
    labels = await teams_ai.label_suggestion_groups(groups)
    return SuggestionsResponse(groups=suggestions_mod.apply_labels(groups, labels))


@router.post("/parse-filter", response_model=ParseFilterResponse)
async def parse_filter(
    payload: ParseFilterRequest,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    filters, source = await teams_ai.parse_filter_text(payload.text)
    if filters is None:
        return ParseFilterResponse(filters=RepPickerFilters(), source="fallback")
    return ParseFilterResponse(filters=filters, source=source)  # type: ignore[arg-type]


@router.post("", response_model=AdminTeamDetailOut)
def create_team(
    payload: TeamCreateIn,
    auth: AuthContext = Depends(require_admin()),
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
):
    _ensure_enabled()
    try:
        return TeamsService().create_team(
            auth.org_id,
            auth.user_id,
            auth.role,
            payload,
            idempotency_key=(idempotency_key or "").strip() or None,
        )
    except Exception as exc:
        raise _map_error(exc) from exc


@router.get("", response_model=list[TeamListItemOut])
def list_teams(auth: AuthContext = Depends(require_org())):
    _ensure_enabled()
    try:
        return TeamsService().list_teams(auth.org_id, auth.user_id, auth.role)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.get("/{team_id}")
def get_team(team_id: UUID, auth: AuthContext = Depends(require_org())):
    _ensure_enabled()
    try:
        return TeamsService().get_team(auth.org_id, auth.user_id, auth.role, team_id)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.patch("/{team_id}", response_model=AdminTeamDetailOut)
def patch_team(
    team_id: UUID,
    payload: TeamPatchIn,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        return TeamsService().patch_team(auth.org_id, auth.user_id, auth.role, team_id, payload)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.post("/{team_id}/members", response_model=AdminTeamDetailOut)
def add_members(
    team_id: UUID,
    payload: MembersAddIn,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        return TeamsService().add_members(auth.org_id, auth.user_id, auth.role, team_id, payload)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.delete("/{team_id}/members/{user_id}", response_model=AdminTeamDetailOut)
def remove_member(
    team_id: UUID,
    user_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        return TeamsService().remove_member(auth.org_id, auth.user_id, auth.role, team_id, user_id)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.post("/{team_id}/archive", response_model=AdminTeamDetailOut)
def archive_team(team_id: UUID, auth: AuthContext = Depends(require_admin())):
    _ensure_enabled()
    try:
        return TeamsService().archive_team(auth.org_id, auth.user_id, auth.role, team_id)
    except Exception as exc:
        raise _map_error(exc) from exc


@router.post("/{team_id}/assignments", response_model=TeamAssignmentOut)
def create_assignment(
    team_id: UUID,
    payload: AssignmentCreateIn,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        return TeamsService().create_assignment(
            auth.org_id, auth.user_id, auth.role, team_id, payload
        )
    except Exception as exc:
        raise _map_error(exc) from exc


@router.patch("/{team_id}/assignments/{assignment_id}", response_model=TeamAssignmentOut)
def patch_assignment(
    team_id: UUID,
    assignment_id: UUID,
    payload: AssignmentPatchIn,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        return TeamsService().patch_assignment(
            auth.org_id, auth.user_id, auth.role, team_id, assignment_id, payload
        )
    except Exception as exc:
        raise _map_error(exc) from exc


@router.delete("/{team_id}/assignments/{assignment_id}")
def delete_assignment(
    team_id: UUID,
    assignment_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    _ensure_enabled()
    try:
        TeamsService().delete_assignment(
            auth.org_id, auth.user_id, auth.role, team_id, assignment_id
        )
    except Exception as exc:
        raise _map_error(exc) from exc
    return {"ok": True}


@router.post(
    "/{team_id}/assignments/{assignment_id}/complete",
    response_model=TeamAssignmentOut,
)
def complete_assignment(
    team_id: UUID,
    assignment_id: UUID,
    auth: AuthContext = Depends(require_org()),
):
    _ensure_enabled()
    try:
        return TeamsService().complete_custom_task(
            auth.org_id, auth.user_id, auth.role, team_id, assignment_id
        )
    except Exception as exc:
        raise _map_error(exc) from exc


@router.get("/{team_id}/performance", response_model=TeamPerformanceOut)
def team_performance(team_id: UUID, auth: AuthContext = Depends(require_org())):
    """Org staff or active team members can read the team agenda / performance summary."""
    _ensure_enabled()
    try:
        return TeamsService().performance(auth.org_id, auth.user_id, auth.role, team_id)
    except Exception as exc:
        raise _map_error(exc) from exc


@internal_router.post("/internal/jobs/team-reminders")
def run_team_reminders_job(
    x_job_secret: Optional[str] = Header(None, alias="X-Job-Secret"),
):
    expected = (settings.TEAM_REMINDERS_JOB_SECRET or "").encode()
    provided = (x_job_secret or "").encode()
    if not expected or not hmac.compare_digest(expected, provided):
        raise HTTPException(status_code=404, detail="Not found")
    from .reminders import run_team_reminders as _run

    return JSONResponse(_run())
