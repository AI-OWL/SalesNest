"""Real Call Capture, Deal Risk Brief, and sidebar counts — /api/v1/manager/call-review."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.features.analytics_v2.overview_kpis import Period
from app.features.auth import AuthContext, require_admin
from app.features.morning_huddle.routes import _call, _period
from app.features.morning_huddle.schemas import AssignmentOut

from . import service
from .schemas import CallDetailOut, CallListOut, DealListOut, NavCountsOut

router = APIRouter(prefix="/manager/call-review")
admin = require_admin()


@router.get("/calls", response_model=CallListOut)
def list_calls(
    team_id: Optional[UUID] = Query(None),
    flagged: bool = Query(False),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=50),
    period: Optional[Period] = Depends(_period),
    auth: AuthContext = Depends(admin),
):
    return _call(service.list_calls, auth, team_id, flagged, page, page_size, period)


@router.get("/calls/{session_id}", response_model=CallDetailOut)
def get_call(session_id: UUID, auth: AuthContext = Depends(admin)):
    return _call(service.get_call, auth, session_id)


@router.post("/calls/{session_id}/assign", response_model=AssignmentOut)
def assign_roleplay(session_id: UUID, auth: AuthContext = Depends(admin)):
    return _call(service.assign_roleplay, auth, session_id)


@router.post("/calls/{session_id}/review")
def review_call(session_id: UUID, auth: AuthContext = Depends(admin)):
    _call(service.review_call, auth, session_id)
    return {"reviewed": True}


@router.get("/deals", response_model=DealListOut)
def list_deals(auth: AuthContext = Depends(admin)):
    return _call(service.list_deals, auth)


@router.get("/nav-counts", response_model=NavCountsOut)
def nav_counts(auth: AuthContext = Depends(admin)):
    return _call(service.nav_counts, auth)
