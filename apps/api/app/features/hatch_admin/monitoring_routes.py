"""
Hatch Admin Monitoring Routes - Endpoints for monitoring rep progress
"""

import logging
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_admin

from .monitoring_schemas import (
    AdminCohortsResponse,
    AllRepsProgressResponse,
    AnalyticsOverviewResponse,
    AnalyticsSearchableMembersResponse,
    MemberAnalyticsSliceResponse,
    RepDetailedProgress,
    RepFlagCreateRequest,
    RepFlagsListResponse,
    RepSkillAnalyticsResponse,
    TeamAnalyticsResponse,
)
from .monitoring_service import HatchMonitoringService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/progress", response_model=AllRepsProgressResponse)
async def get_all_reps_progress(auth: AuthContext = Depends(require_admin())):
    """Get progress summary for all enrolled reps in the organization."""
    service = HatchMonitoringService()
    return service.get_all_reps_progress(auth.org_id, auth.user_id, auth.role)


@router.get("/analytics/members", response_model=AnalyticsSearchableMembersResponse)
async def get_analytics_searchable_members(auth: AuthContext = Depends(require_admin())):
    """Members the viewer may search in analytics (invited reps for admin/manager)."""
    service = HatchMonitoringService()
    return service.get_searchable_members(auth.org_id, auth.user_id, auth.role)


@router.get("/analytics/team", response_model=TeamAnalyticsResponse)
async def get_team_analytics(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchMonitoringService()
    return service.get_team_analytics(
        auth.org_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/analytics/overview", response_model=AnalyticsOverviewResponse)
async def get_analytics_overview(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Unified admin analytics payload — one request for the overview page."""
    service = HatchMonitoringService()
    return service.get_analytics_overview(
        auth.org_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/analytics/member/{user_id}", response_model=MemberAnalyticsSliceResponse)
async def get_member_analytics_slice(
    user_id: str,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Member drill-down without reloading team overview."""
    service = HatchMonitoringService()
    return service.get_member_analytics_slice(
        auth.org_id,
        user_id,
        auth.user_id,
        auth.role,
        days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/progress/{user_id}", response_model=RepDetailedProgress)
async def get_rep_progress(user_id: str, auth: AuthContext = Depends(require_admin())):
    """Get detailed progress for a specific rep."""
    service = HatchMonitoringService()
    result = service.get_rep_detailed_progress(auth.org_id, user_id, auth.user_id, auth.role)
    if not result:
        raise HTTPException(status_code=404, detail="No enrollment found for this user")
    return result


@router.get("/cohorts", response_model=AdminCohortsResponse)
async def get_admin_cohorts(auth: AuthContext = Depends(require_admin())):
    """Hatch course cohorts for team skill analytics team selector."""
    service = HatchMonitoringService()
    return service.get_admin_cohorts(auth.org_id)


@router.get("/reps/{user_id}/skill-analytics", response_model=RepSkillAnalyticsResponse)
async def get_rep_skill_analytics(
    user_id: str,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchMonitoringService()
    return service.get_rep_skill_analytics(
        auth.org_id,
        user_id,
        range_days=range_days,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/rep-flags", response_model=RepFlagsListResponse)
async def list_rep_flags(auth: AuthContext = Depends(require_admin())):
    service = HatchMonitoringService()
    return service.list_rep_flags(auth.org_id, auth.user_id)


@router.post("/rep-flags", status_code=201)
async def create_rep_flag(
    payload: RepFlagCreateRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchMonitoringService()
    service.create_rep_flag(auth.org_id, auth.user_id, payload.rep_id, payload.reason)
    return {"ok": True}
