"""
Onboarding Routes - Thin HTTP handlers
"""

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth.dependencies import get_current_user

from .coach_hints import build_coach_hints
from .engine import OnboardingEngine
from .schemas import (
    CompleteIndividualOnboardingPayload,
    CompleteOnboardingPayload,
    CompleteTeamOnboardingPayload,
    IndividualOnboardingResponse,
    OnboardingCoachHintsRequest,
    OnboardingCoachHintsResponse,
    OnboardingPathSelection,
    OnboardingStatusResponse,
    TeamOnboardingResponse,
)

router = APIRouter()
engine = OnboardingEngine()


@router.get("/status", response_model=OnboardingStatusResponse)
def onboarding_status(user=Depends(get_current_user)):
    user_id = str(user.id)

    try:
        return engine.get_status(user_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post(
    "/coach-hints",
    response_model=OnboardingCoachHintsResponse,
)
def onboarding_coach_hints(body: OnboardingCoachHintsRequest):
    """
    Returns short coaching copy for the unified onboarding experience.
    Heuristic by default; optionally enriched with OpenAI when configured.

    Intentionally unauthenticated: the client may not have a JWT yet during
    anonymous onboarding, and the response is derived only from the request body.
    """
    return build_coach_hints(body.path, dict(body.payload or {}))


@router.post("/select-path")
def select_path(
    payload: OnboardingPathSelection,
    user=Depends(get_current_user),
):
    user_id = str(user.id)
    try:
        return engine.select_path(user_id, payload.path)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete-individual", response_model=IndividualOnboardingResponse)
def complete_individual(
    payload: CompleteIndividualOnboardingPayload,
    user=Depends(get_current_user),
):
    user_id = str(user.id)
    try:
        return engine.complete_individual(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete-team", response_model=TeamOnboardingResponse)
def complete_team(
    payload: CompleteTeamOnboardingPayload,
    user=Depends(get_current_user),
):
    user_id = str(user.id)
    try:
        return engine.complete_team(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete")
def complete_legacy(
    payload: CompleteOnboardingPayload,
    user=Depends(get_current_user),
):
    """Legacy onboarding completion endpoint. Kept for backward compatibility."""
    user_id = str(user.id)
    try:
        return engine.complete_legacy(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/reset")
def reset_onboarding(user=Depends(get_current_user)):
    """Reset onboarding state for the current user (useful for testing)."""
    user_id = str(user.id)
    try:
        return engine.reset_onboarding(user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
