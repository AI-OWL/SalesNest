"""
Playground Routes - Endpoints for scenario browsing and session creation
"""

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, get_auth_context, require_org
from app.features.auth.routes import get_token

from .schemas import (
    PlaygroundScenariosListResponse,
    PlaygroundStartRequest,
    PlaygroundStartResponse,
)
from .service import PlaygroundService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/scenarios", response_model=PlaygroundScenariosListResponse)
async def get_scenarios(
    auth: AuthContext = Depends(get_auth_context),
):
    """Get scenario cards for the organization. Users without an org get an empty list (custom prompt still works)."""
    service = PlaygroundService()
    return await service.get_or_generate_scenarios(auth.org_id, auth.user_id)


@router.post("/scenarios/generate", response_model=PlaygroundScenariosListResponse)
async def generate_scenarios(
    auth: AuthContext = Depends(require_org()),
):
    """Generate (or regenerate) AI scenario cards for the organization (count configured in service)."""
    service = PlaygroundService()
    try:
        return await service.generate_scenarios(auth.org_id, user_id=auth.user_id)
    except Exception as e:
        logger.error(f"Scenario generation failed: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate scenarios")


@router.post("/sessions", response_model=PlaygroundStartResponse)
async def start_session(
    payload: PlaygroundStartRequest,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Start a playground training session from a scenario card or custom prompt."""
    if not payload.scenario_id and not payload.custom_prompt:
        raise HTTPException(
            status_code=400,
            detail="Either scenario_id or custom_prompt is required",
        )

    service = PlaygroundService()
    try:
        return await service.start_session(
            user_id=auth.user_id,
            org_id=auth.org_id,
            scenario_id=payload.scenario_id,
            custom_prompt=payload.custom_prompt,
            call_direction=payload.call_direction,
            training_case=payload.training_case,
            auth_token=token,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.exception("Playground start_session failed")
        raise HTTPException(
            status_code=500,
            detail="Failed to start practice session. Try again in a moment.",
        ) from e
