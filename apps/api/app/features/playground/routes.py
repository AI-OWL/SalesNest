"""
Playground Routes - Endpoints for scenario browsing and session creation
"""

import logging
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.features.auth import AuthContext, get_auth_context, require_admin, require_org
from app.features.auth.routes import get_token

from .schemas import (
    PlaygroundScenarioDraftListResponse,
    PlaygroundScenariosListResponse,
    PlaygroundStartRequest,
    PlaygroundStartResponse,
    RoleplayGuidelinesResponse,
    RoleplayGuidelinesUpdate,
)
from .service import PlaygroundService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/guidelines", response_model=RoleplayGuidelinesResponse)
def get_guidelines(auth: AuthContext = Depends(require_org())):
    """Workspace roleplay rules that new scenarios and live calls follow."""
    from app.voice.roleplay_guidelines import load

    return RoleplayGuidelinesResponse(guidelines=load(auth.org_id))


@router.put("/guidelines", response_model=RoleplayGuidelinesResponse)
def put_guidelines(
    payload: RoleplayGuidelinesUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    """Replace the workspace's roleplay rules. Admin only."""
    from app.voice.roleplay_guidelines import save

    try:
        return RoleplayGuidelinesResponse(guidelines=save(auth.org_id, payload.guidelines))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/scenarios", response_model=PlaygroundScenariosListResponse)
async def get_scenarios(
    auth: AuthContext = Depends(get_auth_context),
):
    """List scenario cards for the organization (catalog fallback; AI generation is POST /scenarios/generate)."""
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


@router.post("/scenarios/draft", response_model=PlaygroundScenarioDraftListResponse)
async def create_scenario_draft(
    auth: AuthContext = Depends(get_auth_context),
    user_prompt: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
):
    """
    Build one or more reviewable practice scenarios from optional user notes
    and/or an uploaded document (PDF lists → multiple drafts).
    """
    service = PlaygroundService()
    try:
        return await service.create_scenario_draft(
            user_id=auth.user_id,
            org_id=auth.org_id,
            user_prompt=user_prompt,
            upload=file,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("Scenario draft failed")
        raise HTTPException(
            status_code=500, detail="Failed to build scenario from document."
        ) from e


@router.post("/sessions", response_model=PlaygroundStartResponse)
async def start_session(
    payload: PlaygroundStartRequest,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Start a playground training session from a scenario card or custom prompt."""
    modes = [
        bool(payload.scenario_id),
        bool(payload.custom_prompt and payload.custom_prompt.strip()),
        bool(payload.confirmed_scenario),
    ]
    if sum(modes) != 1:
        raise HTTPException(
            status_code=400,
            detail="Provide exactly one of scenario_id, custom_prompt, or confirmed_scenario.",
        )

    service = PlaygroundService()
    try:
        return await service.start_session(
            user_id=auth.user_id,
            org_id=auth.org_id,
            scenario_id=payload.scenario_id,
            custom_prompt=payload.custom_prompt,
            confirmed_scenario=payload.confirmed_scenario,
            call_direction=payload.call_direction,
            training_case=payload.training_case,
            difficulty=payload.difficulty,
            customer_personality=payload.customer_personality,
            customer_gender=payload.customer_gender,
            customer_mood=payload.customer_mood,
            situation=payload.situation,
            ambient_setting=payload.ambient_setting,
            ambient_enabled=payload.ambient_enabled,
            ambient_layers=payload.ambient_layers,
            ringtone_enabled=payload.ringtone_enabled,
            call_scope=payload.call_scope,
            call_setup=payload.call_setup,
            auth_token=token,
            dna_focus_id=payload.dna_focus_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.exception("Playground start_session failed")
        raise HTTPException(
            status_code=500,
            detail="Failed to start practice session. Try again in a moment.",
        ) from e
