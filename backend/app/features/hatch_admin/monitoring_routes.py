"""
Hatch Admin Monitoring Routes - Endpoints for monitoring rep progress
"""

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_admin

from .monitoring_schemas import (
    AllRepsProgressResponse,
    RepDetailedProgress,
    TeamAnalyticsResponse,
)
from .monitoring_service import HatchMonitoringService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/progress", response_model=AllRepsProgressResponse)
async def get_all_reps_progress(auth: AuthContext = Depends(require_admin())):
    """Get progress summary for all enrolled reps in the organization."""
    service = HatchMonitoringService()
    return service.get_all_reps_progress(auth.org_id)


@router.get("/analytics/team", response_model=TeamAnalyticsResponse)
async def get_team_analytics(
    range_days: int = 30,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchMonitoringService()
    return service.get_team_analytics(auth.org_id, days=range_days)


@router.get("/progress/{user_id}", response_model=RepDetailedProgress)
async def get_rep_progress(user_id: str, auth: AuthContext = Depends(require_admin())):
    """Get detailed progress for a specific rep."""
    service = HatchMonitoringService()
    result = service.get_rep_detailed_progress(auth.org_id, user_id)
    if not result:
        raise HTTPException(status_code=404, detail="No enrollment found for this user")
    return result
