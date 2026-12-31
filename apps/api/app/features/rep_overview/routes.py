"""Rep Overview KPIs — /api/overview. Always scoped to the signed-in user."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query

from app.features.auth import AuthContext, require_org

from . import service
from .schemas import RepOverviewKpisOut, WeeklyGoalOut, WeeklyGoalUpdate, Window

router = APIRouter()
member = require_org()


@router.get("/kpis", response_model=RepOverviewKpisOut)
def get_kpis(
    background: BackgroundTasks,
    window: Window = Query("7d"),
    auth: AuthContext = Depends(member),
):
    try:
        kpis, job = service.build_kpis(auth.org_id, auth.user_id, int(window[:-1]))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if job:
        background.add_task(service.generate_tip, job)
    return kpis


@router.put("/weekly-goal", response_model=WeeklyGoalOut)
def put_weekly_goal(payload: WeeklyGoalUpdate, auth: AuthContext = Depends(member)):
    try:
        return service.set_weekly_goal(auth.org_id, auth.user_id, payload.weekly_goal)
    except service.GoalsUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
