"""Analytics API routes."""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query

from app.features.analytics.suite.routes import router as suite_router
from app.features.analytics.weekly_intelligence import WeeklyIntelligenceService
from app.features.auth.routes import get_current_user
from app.features.hatch_admin.analytics_range import resolve_analytics_window

router = APIRouter()
router.include_router(suite_router)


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
