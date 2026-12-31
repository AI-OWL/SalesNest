"""SalesNest Analytics — /api/v1/analytics. Scope always comes from auth."""

from __future__ import annotations

import asyncio
import logging
import time
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import ValidationError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.features.auth import AuthContext, require_admin, require_org
from app.features.morning_huddle.routes import _call
from app.features.morning_huddle.schemas import AssignmentOut

from . import export
from . import schemas as s
from . import service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/analytics")
member = require_org()
admin = require_admin()

STREAM_POLL_SECONDS = 8
STREAM_MAX_SECONDS = 300


def filters(
    date_range: s.DateRange = Query("30d"),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    rooftop_id: Optional[UUID] = Query(None),
    role: Optional[str] = Query(None, min_length=1, max_length=80),
    source: s.Source = Query("all"),
) -> s.AnalyticsFilters:
    try:
        return s.AnalyticsFilters(
            date_range=date_range,
            start_date=start_date,
            end_date=end_date,
            rooftop_id=rooftop_id,
            role=(role or "").strip() or None,
            source=source,
        )
    except ValidationError as e:
        msg = str(e.errors()[0].get("msg", "Invalid filters")).removeprefix("Value error, ")
        raise HTTPException(status_code=422, detail=msg) from e


F = Depends(filters)
A = Depends(member)


@router.get("/filters", response_model=s.FilterOptionsOut)
def get_filters(rooftop_id: Optional[UUID] = Query(None), auth: AuthContext = A):
    return _call(service.filter_options, auth, rooftop_id)


@router.get("/revenue-activation", response_model=s.RevenueActivationOut)
def get_revenue(f: s.AnalyticsFilters = F, auth: AuthContext = A):
    return _call(service.revenue, auth, f)


@router.post("/crm-sync", response_model=s.CrmSyncOut)
async def sync_crm(rooftop_id: Optional[UUID] = Query(None), auth: AuthContext = Depends(admin)):
    orgs = await run_in_threadpool(_call, service.crm_targets, auth, rooftop_id)
    return await service.sync_crm(orgs)


@router.get("/teams", response_model=s.TeamsOut)
def get_teams(
    group_by: Optional[s.GroupBy] = Query(None), f: s.AnalyticsFilters = F, auth: AuthContext = A
):
    return _call(service.teams, auth, f, group_by)


@router.get("/reps", response_model=s.RepsOut)
def get_reps(f: s.AnalyticsFilters = F, auth: AuthContext = A):
    return _call(service.reps, auth, f)


@router.get("/reps/{rep_id}", response_model=s.RepDetailOut)
def get_rep(rep_id: UUID, f: s.AnalyticsFilters = F, auth: AuthContext = A):
    return _call(service.rep, auth, f, rep_id)


@router.get("/real-calls", response_model=s.RealCallsOut)
def get_calls(
    page: int = Query(1, ge=1, le=10000),
    page_size: int = Query(8, ge=1, le=50),
    f: s.AnalyticsFilters = F,
    auth: AuthContext = A,
):
    return _call(service.calls, auth, f, page, page_size)


@router.post("/real-calls/{call_id}/roleplay", response_model=AssignmentOut)
def assign_roleplay(call_id: UUID, auth: AuthContext = Depends(admin)):
    return _call(service.assign_roleplay, auth, call_id)


@router.get("/courses", response_model=s.CoursesOut)
def get_courses(f: s.AnalyticsFilters = F, auth: AuthContext = A):
    return _call(service.courses, auth, f)


@router.get("/export")
def export_csv(
    tab: s.Tab = Query(...),
    group_by: Optional[s.GroupBy] = Query(None),
    f: s.AnalyticsFilters = F,
    auth: AuthContext = A,
):
    rows = _call(export.rows_for, auth, f, tab, group_by)
    return StreamingResponse(
        export.stream(rows),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="salesnest-{tab}.csv"'},
    )


@router.get("/stream")
async def stream(request: Request, auth: AuthContext = A, db: Session = Depends(get_db)):
    """SSE that emits `invalidate` when new activity lands. Carries no data itself."""
    orgs, only = await run_in_threadpool(_call, service.watch_target, auth)
    await run_in_threadpool(db.close)  # don't hold the auth connection while streaming

    async def events():
        last = await run_in_threadpool(service.watch_mark, orgs, only)
        yield "event: ready\ndata: {}\n\n"
        deadline = time.monotonic() + STREAM_MAX_SECONDS
        while time.monotonic() < deadline:
            await asyncio.sleep(STREAM_POLL_SECONDS)
            if await request.is_disconnected():
                return
            try:
                mark = await run_in_threadpool(service.watch_mark, orgs, only)
            except Exception:
                logger.warning("Analytics stream check failed", exc_info=True)
                return
            if mark != last:
                last = mark
                yield "event: invalidate\ndata: {}\n\n"
            else:
                yield ": keep-alive\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
