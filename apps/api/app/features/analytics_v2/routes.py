"""Analytics v2 HTTP API — /api/analytics/v2/..."""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.analytics_v2 import service
from app.features.analytics_v2.member_profile import build_member_profile
from app.features.analytics_v2.overview_kpis import build_overview_kpis, resolve_period
from app.features.analytics_v2.schemas import (
    AnalyticsMetaOut,
    MemberProfileOut,
    OverviewKpisOut,
    PrimaryTab,
    RepTableOut,
    TabSummaryOut,
)
from app.features.analytics_v2.scope import AnalyticsScope, resolve_scope
from app.features.auth import AuthContext, require_admin, require_org

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v2", tags=["Analytics V2"])

ScopeTypeParam = Literal["self", "rep", "team", "location", "portfolio"]


def _default_range() -> tuple[date, date]:
    end = date.today()
    start = end - timedelta(days=29)
    return start, end


def _resolve_dates(
    range_days: Optional[int],
    start_date: Optional[date],
    end_date: Optional[date],
) -> tuple[date, date]:
    if start_date is not None and end_date is not None:
        if end_date < start_date:
            raise HTTPException(status_code=400, detail="end_date must be >= start_date")
        return start_date, end_date
    if range_days is not None:
        end = date.today()
        start = end - timedelta(days=max(1, range_days) - 1)
        return start, end
    return _default_range()


@router.get("/meta", response_model=AnalyticsMetaOut)
def get_meta(
    range_days: Optional[int] = Query(None, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
):
    start, end = _resolve_dates(range_days, start_date, end_date)
    return service.build_meta(db, auth, start=start, end=end)


@router.get("/overview-kpis", response_model=OverviewKpisOut)
def get_overview_kpis(
    team_id: Optional[UUID] = Query(None),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    tz: Optional[str] = Query(None, max_length=64),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    try:
        scope = resolve_scope(
            db, auth, scope_type="team" if team_id else "location", scope_id=team_id
        )
        return build_overview_kpis(db, scope, resolve_period(start_date, end_date, tz))
    except PermissionError as e:
        raise HTTPException(status_code=404, detail="Not found") from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/members/{user_id}/profile", response_model=MemberProfileOut)
def get_member_profile(
    user_id: UUID,
    start_date: date = Query(...),
    end_date: date = Query(...),
    tz: Optional[str] = Query(None, max_length=64),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    """Everything one workspace member, rep or admin, has practiced, learned, and achieved."""
    try:
        if user_id == auth.user_id:  # an owner viewing another unit isn't a member of it
            scope = AnalyticsScope(
                auth.org_id, user_id, auth.role, "self", user_id, frozenset({user_id})
            )
        else:
            scope = resolve_scope(db, auth, scope_type="rep", scope_id=user_id)
        return build_member_profile(db, scope, user_id, resolve_period(start_date, end_date, tz))
    except PermissionError as e:
        raise HTTPException(status_code=404, detail="Not found") from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/{tab}/summary", response_model=TabSummaryOut)
def get_tab_summary(
    tab: PrimaryTab,
    range_days: Optional[int] = Query(None, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    granularity: Optional[Literal["day", "week", "month"]] = Query(None),
    scope_type: ScopeTypeParam = Query("location"),
    scope_id: Optional[UUID] = Query(None),
    compare: bool = Query(True),
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
):
    start, end = _resolve_dates(range_days, start_date, end_date)
    try:
        scope = resolve_scope(db, auth, scope_type=scope_type, scope_id=scope_id)
        return service.build_tab_summary(
            db,
            auth,
            scope,
            tab=tab,
            start=start,
            end=end,
            granularity=granularity,
            compare=compare,
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/{tab}/reps", response_model=RepTableOut)
def get_tab_reps(
    tab: PrimaryTab,
    range_days: Optional[int] = Query(None, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    scope_type: ScopeTypeParam = Query("location"),
    scope_id: Optional[UUID] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: Optional[str] = Query(None, max_length=120),
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
):
    start, end = _resolve_dates(range_days, start_date, end_date)
    try:
        scope = resolve_scope(db, auth, scope_type=scope_type, scope_id=scope_id)
        return service.build_rep_table(
            db,
            scope,
            tab=tab,
            start=start,
            end=end,
            page=page,
            page_size=page_size,
            search=search,
        )
    except PermissionError as e:
        # Fail closed — do not leak existence
        raise HTTPException(status_code=404, detail="Not found") from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
