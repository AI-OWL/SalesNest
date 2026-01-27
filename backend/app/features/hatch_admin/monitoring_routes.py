"""
Hatch Admin Monitoring Routes - Endpoints for monitoring rep progress
"""

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth.dependencies import get_current_user

from .monitoring_schemas import AllRepsProgressResponse, RepDetailedProgress
from .monitoring_service import HatchMonitoringService
from .service import HatchAdminService

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_org_id(user) -> str:
    """Extract org_id from authenticated user. Raises if not owner/admin."""
    service = HatchAdminService()
    profile = service.require_owner_or_admin(str(user.id))
    return profile.organization_id


@router.get("/progress", response_model=AllRepsProgressResponse)
async def get_all_reps_progress(user=Depends(get_current_user)):
    """Get progress summary for all enrolled reps in the organization."""
    try:
        org_id = _get_org_id(user)
        service = HatchMonitoringService()
        return service.get_all_reps_progress(org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/progress/{user_id}", response_model=RepDetailedProgress)
async def get_rep_progress(user_id: str, user=Depends(get_current_user)):
    """Get detailed progress for a specific rep."""
    try:
        org_id = _get_org_id(user)
        service = HatchMonitoringService()
        result = service.get_rep_detailed_progress(org_id, user_id)
        if not result:
            raise HTTPException(status_code=404, detail="No enrollment found for this user")
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
