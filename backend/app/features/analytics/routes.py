"""Analytics API routes."""

from fastapi import APIRouter, Depends

from app.features.analytics.weekly_intelligence import WeeklyIntelligenceService
from app.features.auth.routes import get_current_user

router = APIRouter()


@router.get("/weekly-intelligence")
async def get_weekly_intelligence(current_user=Depends(get_current_user)):
    """Cached weekly performance report for the current user."""
    service = WeeklyIntelligenceService()
    return await service.get_report(str(current_user.id), skip_cache=False)


@router.post("/weekly-intelligence/refresh")
async def refresh_weekly_intelligence(current_user=Depends(get_current_user)):
    """Force regeneration (bypass cache)."""
    service = WeeklyIntelligenceService()
    return await service.get_report(str(current_user.id), skip_cache=True)
