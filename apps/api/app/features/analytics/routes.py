"""Analytics API routes."""

from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.features.analytics.course_insights import build_course_insights, parse_insights_range
from app.features.analytics.suite.routes import router as suite_router
from app.features.analytics.weekly_intelligence import WeeklyIntelligenceService
from app.features.analytics_v2.routes import router as analytics_v2_router
from app.features.auth.routes import get_current_user
from app.features.hatch_admin.analytics_range import resolve_analytics_window

router = APIRouter()
router.include_router(suite_router)
router.include_router(analytics_v2_router)


@router.get("/course-insights")
def get_course_insights(
    current_user=Depends(get_current_user),
    range: Optional[str] = Query("14d"),
    range_days: Optional[int] = Query(None, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    enrollment_id: Optional[UUID] = Query(None),
):
    """One learner Course Analytics payload. Existing analytics routes are unchanged."""
    if start_date is not None and end_date is not None:
        window = resolve_analytics_window(14, start_date, end_date)
    else:
        window = parse_insights_range(range, range_days)
    return build_course_insights(
        str(current_user.id),
        enrollment_id=enrollment_id,
        window=window,
    )


@router.get("/weekly-intelligence")
async def get_weekly_intelligence(
    current_user=Depends(get_current_user),
    range_days: int = Query(7, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
):
    """Cached weekly performance report for the current user."""
    window = resolve_analytics_window(range_days, start_date, end_date)
    service = WeeklyIntelligenceService()
    return await service.get_report(str(current_user.id), skip_cache=False, window=window)


@router.post("/weekly-intelligence/refresh")
async def refresh_weekly_intelligence(
    current_user=Depends(get_current_user),
    range_days: int = Query(7, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
):
    """Force regeneration (bypass cache)."""
    window = resolve_analytics_window(range_days, start_date, end_date)
    service = WeeklyIntelligenceService()
    return await service.get_report(str(current_user.id), skip_cache=True, window=window)
