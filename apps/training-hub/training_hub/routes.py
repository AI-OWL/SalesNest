"""
Training Hub — predefined scenario catalog and session start.

Voice calls use LiveKit: POST /api/voice/livekit/sessions/{id}/token + apps/voice-agent worker.
"""

from __future__ import annotations

from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.database import get_db_session
from app.features.auth.routes import get_current_user, get_token
from app.models.profiles import Profile
from training_hub.data.real_estate_scenarios import ALL_SCENARIOS, get_scenario_by_id
from training_hub.models.scenario import Industry, PredefinedScenario
from training_hub.scenario_voice_start import start_predefined_scenario_session

router = APIRouter()


class ScenarioCardResponse(BaseModel):
    id: str
    title: str
    focus_area: str
    difficulty: str
    card_description: str
    tags: list[str]
    estimated_duration_minutes: int
    industry_id: str = "generic"
    context_injection: Optional[str] = None


class StartScenarioBody(BaseModel):
    user_display_name: Optional[str] = Field(
        None,
        max_length=120,
        description="Rep name embedded in the scenario prompt (optional).",
    )
    call_direction: Literal["inbound", "outbound"] = Field(
        "outbound",
        description=(
            "outbound = trainee called the catalog persona (persona answers the phone); "
            "inbound = catalog persona called the trainee (persona opens with motive)."
        ),
    )
    training_case: Literal["worst_case", "typical", "best_case"] = Field(
        "typical",
        description="worst_case = red-team hardness; typical = balanced; best_case = more cooperative counterpart.",
    )


class StartScenarioResponse(BaseModel):
    session_id: str
    persona_id: str


def filter_scenarios_by_industry(
    scenarios: list[PredefinedScenario], industry_id: str
) -> tuple[list[PredefinedScenario], bool]:
    """Return (list, exact_match). If no industry-specific scenarios, fall back to generic."""
    industry_tagged = [s for s in scenarios if s.industry.value == industry_id]
    if industry_tagged:
        return industry_tagged, True
    generic = [s for s in scenarios if s.industry == Industry.GENERIC]
    if generic:
        return generic, False
    return list(scenarios), False


def _profile_industry(user_id: str) -> str:
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == UUID(user_id)).first()
        if not prof or not prof.onboarding_data:
            return "automobile"
        return str(prof.onboarding_data.get("industry_context") or "automobile").strip().lower()


def _scenario_to_card(
    s: PredefinedScenario, *, context_injection: Optional[str] = None
) -> ScenarioCardResponse:
    return ScenarioCardResponse(
        id=s.id,
        title=s.title,
        focus_area=s.focus_area.value,
        difficulty=s.difficulty.value,
        card_description=s.card_description,
        tags=list(s.tags),
        estimated_duration_minutes=s.estimated_duration_minutes,
        industry_id=s.industry.value,
        context_injection=context_injection,
    )


@router.get("/scenarios", response_model=list[ScenarioCardResponse])
async def list_predefined_scenarios(
    current_user=Depends(get_current_user),
):
    iid = _profile_industry(str(current_user.id))
    filtered, exact = filter_scenarios_by_industry(ALL_SCENARIOS, iid)
    inj = None if exact else iid
    return [_scenario_to_card(s, context_injection=inj) for s in filtered]


@router.post(
    "/scenarios/{scenario_id}/start-session",
    response_model=StartScenarioResponse,
)
async def start_scenario_session(
    scenario_id: str,
    body: StartScenarioBody = StartScenarioBody(),
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    if not get_scenario_by_id(scenario_id):
        raise HTTPException(status_code=404, detail="Scenario not found")

    org_id: Optional[UUID] = None
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == UUID(str(current_user.id))).first()
        if prof and prof.organization_id:
            org_id = prof.organization_id

    try:
        session_id, persona_id = await start_predefined_scenario_session(
            user_id=UUID(str(current_user.id)),
            token=token,
            scenario_id=scenario_id,
            user_display_name=body.user_display_name,
            call_direction=body.call_direction,
            training_case=body.training_case,
            organization_id=org_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e)) from e

    return StartScenarioResponse(session_id=session_id, persona_id=persona_id)
