"""
Onboarding Routes - Thin HTTP handlers
"""

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, get_auth_context

from .engine import OnboardingEngine
from .schemas import (
    CompleteIndividualOnboardingPayload,
    CompleteOnboardingPayload,
    CompleteTeamOnboardingPayload,
    IndividualOnboardingResponse,
    OnboardingPathSelection,
    OnboardingStatusResponse,
    TeamOnboardingResponse,
)

router = APIRouter()
engine = OnboardingEngine()


@router.get("/status", response_model=OnboardingStatusResponse)
def onboarding_status(auth: AuthContext = Depends(get_auth_context)):
    user_id = str(auth.user_id)
    try:
        return engine.get_status(user_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/select-path")
def select_path(
    payload: OnboardingPathSelection,
    auth: AuthContext = Depends(get_auth_context),
):
    user_id = str(auth.user_id)
    try:
        return engine.select_path(user_id, payload.path)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete-individual", response_model=IndividualOnboardingResponse)
def complete_individual(
    payload: CompleteIndividualOnboardingPayload,
    auth: AuthContext = Depends(get_auth_context),
):
    user_id = str(auth.user_id)
    try:
        return engine.complete_individual(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete-team", response_model=TeamOnboardingResponse)
def complete_team(
    payload: CompleteTeamOnboardingPayload,
    auth: AuthContext = Depends(get_auth_context),
):
    user_id = str(auth.user_id)
    try:
        return engine.complete_team(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete")
def complete_legacy(
    payload: CompleteOnboardingPayload,
    auth: AuthContext = Depends(get_auth_context),
):
    """Legacy onboarding completion endpoint. Kept for backward compatibility."""
    user_id = str(auth.user_id)
    try:
        return engine.complete_legacy(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/reset")
def reset_onboarding(auth: AuthContext = Depends(get_auth_context)):
    """Reset onboarding state for the current user (useful for testing)."""
    user_id = str(auth.user_id)
    try:
        return engine.reset_onboarding(user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
