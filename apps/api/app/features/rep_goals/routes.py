"""Rep monthly sales goal routes — signed-in user only."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.features.auth import AuthContext, require_admin, require_org

from .schemas import (
    RepMonthlyGoalOut,
    RepMonthlySalesUpdate,
    RepMonthlyTargetUpdate,
    TeamMonthlyGoalOut,
    TeamTargetsUpdate,
)
from .service import RepGoalsService

router = APIRouter()


def _default_year_month(year: Optional[int], month: Optional[int]) -> tuple[int, int]:
    now = datetime.utcnow()
    return (year if year is not None else now.year, month if month is not None else now.month)


@router.get("/me", response_model=RepMonthlyGoalOut)
def get_my_monthly_goal(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    auth: AuthContext = Depends(require_org()),
):
    y, m = _default_year_month(year, month)
    return RepGoalsService().get_month(auth.org_id, auth.user_id, y, m)


@router.put("/me/sales", response_model=RepMonthlyGoalOut)
def update_my_monthly_sales(
    payload: RepMonthlySalesUpdate,
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    auth: AuthContext = Depends(require_org()),
):
    y, m = _default_year_month(year, month)
    try:
        return RepGoalsService().upsert_sales(auth.org_id, auth.user_id, y, m, payload.sales_amount)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.put("/me/target", response_model=RepMonthlyGoalOut)
def update_my_monthly_target(
    payload: RepMonthlyTargetUpdate,
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    auth: AuthContext = Depends(require_org()),
):
    y, m = _default_year_month(year, month)
    try:
        return RepGoalsService().upsert_target(
            auth.org_id, auth.user_id, y, m, payload.target_amount
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/team", response_model=TeamMonthlyGoalOut)
def get_team_monthly_goals(
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    auth: AuthContext = Depends(require_admin()),
):
    """Admin: sum of rep self-reported sales and targets for the month."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    y, m = _default_year_month(year, month)
    return RepGoalsService().team_month(auth.org_id, y, m)


@router.put("/team/targets", response_model=TeamMonthlyGoalOut)
def upsert_team_monthly_targets(
    payload: TeamTargetsUpdate,
    year: Optional[int] = Query(default=None, ge=2000, le=2100),
    month: Optional[int] = Query(default=None, ge=1, le=12),
    auth: AuthContext = Depends(require_admin()),
):
    """Admin: set monthly revenue targets for reps (selected month only)."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    y, m = _default_year_month(year, month)
    try:
        return RepGoalsService().upsert_team_targets(
            auth.org_id,
            y,
            m,
            [(item.user_id, item.target_amount) for item in payload.targets],
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
