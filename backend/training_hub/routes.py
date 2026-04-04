"""
Training Hub — predefined scenario catalog and session start (voice-compatible).

Uses the same TrainingSession + Persona + /api/voice/agent/ws/{session_id} path as lead practice.
"""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.features.auth.routes import get_current_user, get_token
from app.features.personas.dto import PersonaCreate
from app.features.personas.engine import PersonaEngine
from app.features.training.dto import TrainingSessionCreate
from app.features.training.engine import TrainingEngine
from app.features.training.voice_persona_bridge import SCENARIO_PRACTICE_TAG
from training_hub.data.real_estate_scenarios import ALL_SCENARIOS, get_scenario_by_id
from training_hub.models.scenario import PersonalityType, PredefinedScenario
from training_hub.services.scenario_prompt_builder import ScenarioSystemPromptBuilder
from voice.training_call_case import normalize_training_case
from voice.training_call_direction import normalize_call_direction

router = APIRouter()

_DISC_LETTER = {
    PersonalityType.DOMINANT: "D",
    PersonalityType.INFLUENTIAL: "I",
    PersonalityType.STEADY: "S",
    PersonalityType.CONSCIENTIOUS: "C",
}

_BIG5_BY_DISC: dict[str, dict[str, float]] = {
    "D": {
        "openness": 50.0,
        "conscientiousness": 60.0,
        "extraversion": 75.0,
        "agreeableness": 35.0,
        "neuroticism": 40.0,
    },
    "I": {
        "openness": 65.0,
        "conscientiousness": 45.0,
        "extraversion": 85.0,
        "agreeableness": 75.0,
        "neuroticism": 30.0,
    },
    "S": {
        "openness": 45.0,
        "conscientiousness": 55.0,
        "extraversion": 35.0,
        "agreeableness": 80.0,
        "neuroticism": 45.0,
    },
    "C": {
        "openness": 60.0,
        "conscientiousness": 85.0,
        "extraversion": 30.0,
        "agreeableness": 55.0,
        "neuroticism": 40.0,
    },
}


class ScenarioCardResponse(BaseModel):
    id: str
    title: str
    focus_area: str
    difficulty: str
    card_description: str
    tags: list[str]
    estimated_duration_minutes: int


class StartScenarioBody(BaseModel):
    user_display_name: Optional[str] = Field(
        None,
        max_length=120,
        description="Rep name embedded in the scenario prompt (optional).",
    )
    call_direction: Literal["inbound", "outbound"] = Field(
        "outbound",
        description="outbound = you are the callee; inbound = you dialed the rep.",
    )
    training_case: Literal["worst_case", "typical", "best_case"] = Field(
        "typical",
        description="worst_case = red-team hardness; typical = balanced; best_case = more cooperative counterpart.",
    )


class StartScenarioResponse(BaseModel):
    session_id: str
    persona_id: str


def _scenario_to_card(s: PredefinedScenario) -> ScenarioCardResponse:
    return ScenarioCardResponse(
        id=s.id,
        title=s.title,
        focus_area=s.focus_area.value,
        difficulty=s.difficulty.value,
        card_description=s.card_description,
        tags=list(s.tags),
        estimated_duration_minutes=s.estimated_duration_minutes,
    )


def _persona_payload(scenario: PredefinedScenario, user_name: str) -> PersonaCreate:
    disc = _DISC_LETTER[scenario.personality_type]
    ep = scenario.emotional_profile
    builder = ScenarioSystemPromptBuilder()
    body = builder.build(
        scenario,
        user_name=user_name,
        script_opening_delivered_externally=True,
    )
    system_prompt = f"{SCENARIO_PRACTICE_TAG}\n{body}"
    objections = [o.objection_text for o in scenario.objections]
    age_range = str(scenario.persona_age) if scenario.persona_age is not None else None
    return PersonaCreate(
        name=scenario.persona_name,
        industry="Real Estate",
        disc_type=disc,
        gender=(
            scenario.persona_gender
            if scenario.persona_gender in ("male", "female", "non-binary")
            else None
        ),
        age_range=age_range,
        tone=scenario.personality_type.value,
        objection_patterns=objections,
        background=scenario.situation_brief[:8000] if scenario.situation_brief else None,
        system_prompt=system_prompt,
        is_active=True,
        big5_traits=dict(_BIG5_BY_DISC[disc]),
        vad_valence=float(ep.valence),
        vad_arousal=float(ep.arousal),
        vad_dominance=float(ep.dominance),
        dominant_emotion=(ep.primary_emotion or "neutral")[:64],
    )


def _session_metadata(
    scenario: PredefinedScenario, *, call_direction: str, training_case: str
) -> dict:
    vd = scenario.voice_directives
    voice = (vd.preferred_tts_voice or "").strip().lower()
    return {
        "mode": "scenario_practice",
        "scenario_id": scenario.id,
        "scenario_title": scenario.title,
        "scenario_description": (scenario.situation_brief or "")[:12000],
        "user_role": scenario.user_role,
        "persona_role": scenario.persona_role,
        "scenario_objectives": list(scenario.win_conditions or [])[:24],
        "opening_line": scenario.opening_line,
        "difficulty": scenario.difficulty.value,
        "focus_area": scenario.focus_area.value,
        "preferred_openai_voice": voice or None,
        "speech_rate_modifier": float(vd.speech_rate_modifier),
        "interrupts_user": bool(vd.interrupts_user),
        "long_silences": bool(vd.long_silences),
        "talks_over_emotions": bool(vd.talks_over_emotions),
        "call_direction": call_direction,
        "training_case": training_case,
    }


@router.get("/scenarios", response_model=list[ScenarioCardResponse])
async def list_predefined_scenarios(
    current_user=Depends(get_current_user),
):
    _ = current_user
    return [_scenario_to_card(s) for s in ALL_SCENARIOS]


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
    scenario = get_scenario_by_id(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")

    user_name = body.user_display_name or "the agent"
    if not user_name.strip():
        user_name = "the agent"

    pe = PersonaEngine()
    persona = await pe.create_persona(_persona_payload(scenario, user_name.strip()))
    if not persona or not persona.id:
        raise HTTPException(status_code=500, detail="Failed to create scenario persona")

    engine = TrainingEngine(token=token)
    meta = _session_metadata(
        scenario,
        call_direction=normalize_call_direction(body.call_direction),
        training_case=normalize_training_case(body.training_case),
    )
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(current_user.id),
            persona_id=str(persona.id),
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise HTTPException(status_code=500, detail="Failed to create training session")

    return StartScenarioResponse(session_id=str(created.id), persona_id=str(persona.id))
