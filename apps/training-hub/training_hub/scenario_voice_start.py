"""
Start a voice training session from a catalog PredefinedScenario.

Shared by Training Hub API routes and Playground (predefined slug ids).
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from app.features.personas.dto import PersonaCreate, PersonaResponse
from app.features.training.dto import TrainingSessionCreate
from app.features.training.engine import TrainingEngine
from app.features.training.voice_persona_bridge import SCENARIO_PRACTICE_TAG
from training_hub.data.real_estate_scenarios import get_scenario_by_id
from training_hub.models.scenario import Industry, PersonalityType, PredefinedScenario
from training_hub.services.scenario_prompt_builder import ScenarioSystemPromptBuilder
from app.voice.training_call_case import normalize_training_case
from app.voice.training_call_direction import normalize_call_direction

_DISC_LETTER = {
    PersonalityType.DOMINANT: "D",
    PersonalityType.INFLUENTIAL: "I",
    PersonalityType.STEADY: "S",
    PersonalityType.CONSCIENTIOUS: "C",
}


def persona_disc_letter(scenario: PredefinedScenario) -> str:
    """Single-letter DISC code for UI badges."""
    return _DISC_LETTER[scenario.personality_type]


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

_INDUSTRY_LABEL = {
    Industry.REAL_ESTATE: "Real Estate",
    Industry.GENERIC: "General Sales",
    Industry.AUTOMOBILE: "Automobile",
}


def persona_payload_from_predefined(
    scenario: PredefinedScenario,
    user_name: str,
    *,
    call_direction: str = "outbound",
    hidden_buyer_profile: Optional[dict] = None,
) -> PersonaCreate:
    disc = _DISC_LETTER[scenario.personality_type]
    ep = scenario.emotional_profile
    builder = ScenarioSystemPromptBuilder()
    direction = normalize_call_direction(call_direction)
    body = builder.build(
        scenario,
        user_name=user_name,
        script_opening_delivered_externally=True,
        call_direction=direction,
        hidden_buyer_profile=hidden_buyer_profile,
    )
    system_prompt = f"{SCENARIO_PRACTICE_TAG}\n{body}"
    objections = [o.objection_text for o in scenario.objections]
    age_range = str(scenario.persona_age) if scenario.persona_age is not None else None
    return PersonaCreate(
        name=scenario.persona_name,
        industry=_INDUSTRY_LABEL.get(scenario.industry, "General Sales"),
        disc_type=disc,
        gender=(
            scenario.persona_gender
            if scenario.persona_gender in ("male", "female", "non-binary")
            else None
        ),
        age_range=age_range,
        tone=scenario.personality_type.value,
        objection_patterns=objections,
        background=(
            scenario.situation_brief[:8000] if scenario.situation_brief else None
        ),
        system_prompt=system_prompt,
        is_active=True,
        big5_traits=dict(_BIG5_BY_DISC[disc]),
        vad_valence=float(ep.valence),
        vad_arousal=float(ep.arousal),
        vad_dominance=float(ep.dominance),
        dominant_emotion=(ep.primary_emotion or "neutral")[:64],
    )


def persona_response_from_predefined(
    scenario: PredefinedScenario,
    user_name: str,
    *,
    call_direction: str = "outbound",
    hidden_buyer_profile: Optional[dict] = None,
) -> PersonaResponse:
    """In-memory persona for voice — no DB row (faster session start)."""
    payload = persona_payload_from_predefined(
        scenario,
        user_name,
        call_direction=call_direction,
        hidden_buyer_profile=hidden_buyer_profile,
    )
    now = datetime.now(timezone.utc)
    return PersonaResponse(
        id=uuid.uuid4(),
        name=payload.name,
        industry=payload.industry,
        disc_type=payload.disc_type,
        gender=payload.gender,
        age_range=payload.age_range,
        tone=payload.tone,
        objection_patterns=list(payload.objection_patterns or []),
        background=payload.background,
        system_prompt=payload.system_prompt,
        is_active=True,
        big5_traits=dict(payload.big5_traits or {}),
        vad_valence=payload.vad_valence,
        vad_arousal=payload.vad_arousal,
        vad_dominance=payload.vad_dominance,
        dominant_emotion=payload.dominant_emotion,
        created_at=now,
        updated_at=now,
    )


def session_metadata_from_predefined(
    scenario: PredefinedScenario,
    *,
    call_direction: str,
    training_case: str,
    user_name: Optional[str] = None,
    difficulty: Optional[str] = None,
    customer_personality: Optional[str] = None,
    customer_gender: Optional[str] = None,
    customer_mood: Optional[str] = None,
    situation: Optional[str] = None,
    ambient_setting: Optional[str] = None,
    ambient_enabled: Optional[bool] = None,
    ambient_layers: Optional[list[str]] = None,
    ringtone_enabled: Optional[bool] = None,
    call_scope: Optional[str] = None,
    call_setup: Optional[dict] = None,
) -> dict:
    from app.voice.call_setup import (
        build_call_setup_config,
        situation_to_ambient_setting,
    )

    vd = scenario.voice_directives
    voice = (vd.preferred_tts_voice or "").strip().lower()
    direction = normalize_call_direction(call_direction)
    if scenario.id == "auto_phone_appointment_come_inside":
        direction = "inbound"
    persona_gender = (
        scenario.persona_gender
        if scenario.persona_gender in ("male", "female", "non-binary")
        else None
    )

    raw_setup: dict = {
        "scenario_id": scenario.id,
        "difficulty": difficulty or scenario.difficulty.value,
        "customer_personality": customer_personality or "generic",
        "customer_gender": customer_gender or persona_gender or "neutral",
        "customer_mood": customer_mood or "calm",
        "situation": situation or ambient_setting or "at_work",
        "call_scope": call_scope or "full_call",
        "call_direction": direction,
        "ambient_enabled": True if ambient_enabled is None else bool(ambient_enabled),
        "ambient_layers": list(ambient_layers or []),
        "ringtone_enabled": (
            True if ringtone_enabled is None else bool(ringtone_enabled)
        ),
    }
    if isinstance(call_setup, dict):
        raw_setup.update({k: v for k, v in call_setup.items() if v is not None})
        raw_setup["scenario_id"] = scenario.id

    cfg = build_call_setup_config({"call_setup": raw_setup})
    effective_gender = (
        cfg.customer_gender
        if cfg.customer_gender in ("male", "female")
        else persona_gender
    )
    if effective_gender == "male" and voice in ("nova", "shimmer", "coral", "sage"):
        voice = "echo"
    elif effective_gender == "female" and voice in ("echo", "onyx", "fable"):
        voice = "nova"

    meta: dict = {
        "mode": "scenario_practice",
        "scenario_id": scenario.id,
        "scenario_title": scenario.title,
        "persona_name": scenario.persona_name,
        "persona_gender": effective_gender,
        "customer_gender": cfg.customer_gender,
        "opening_line": scenario.opening_line,
        "difficulty": cfg.difficulty,
        "customer_personality": cfg.customer_personality,
        "customer_mood": cfg.customer_mood,
        "situation": cfg.situation,
        "ambient_setting": situation_to_ambient_setting(cfg.situation),
        "ambient_enabled": cfg.ambient_enabled,
        "ambient_layers": cfg.resolved_ambient_layers(),
        "ringtone_enabled": cfg.ringtone_enabled,
        "call_scope": cfg.call_scope,
        "call_setup": cfg.model_dump(),
        "setup_hash": cfg.setup_hash(),
        "focus_area": scenario.focus_area.value,
        "preferred_openai_voice": voice or None,
        "speech_rate_modifier": float(vd.speech_rate_modifier),
        "interrupts_user": bool(vd.interrupts_user),
        "long_silences": bool(vd.long_silences),
        "talks_over_emotions": bool(vd.talks_over_emotions),
        "call_direction": cfg.call_direction,
        "training_case": training_case,
        "scenario_goals": list(scenario.goals or []),
        "objectives": list(scenario.goals or []),
        "win_conditions": list(scenario.win_conditions or []),
    }
    if user_name:
        meta["practice_user_name"] = user_name.strip()[:200]
    if cfg.call_direction == "inbound":
        reason = (scenario.card_description or scenario.title or "").strip()
        if reason:
            meta["inbound_reason"] = reason[:500]
    return meta


async def start_predefined_scenario_session(
    *,
    user_id: UUID,
    token: str,
    scenario_id: str,
    user_display_name: Optional[str],
    call_direction: str,
    training_case: str,
    organization_id: Optional[UUID] = None,
    dna_focus_id: Optional[str] = None,
    difficulty: Optional[str] = None,
    customer_personality: Optional[str] = None,
    customer_gender: Optional[str] = None,
    customer_mood: Optional[str] = None,
    situation: Optional[str] = None,
    ambient_setting: Optional[str] = None,
    ambient_enabled: Optional[bool] = None,
    ambient_layers: Optional[list[str]] = None,
    ringtone_enabled: Optional[bool] = None,
    call_scope: Optional[str] = None,
    call_setup: Optional[dict] = None,
) -> tuple[str, str]:
    """
    Create persona + training session for a catalog scenario id.
    Returns (session_id, persona_display_name).
    """
    scenario = get_scenario_by_id(scenario_id)
    if not scenario:
        raise ValueError("Scenario not found")

    user_name = (user_display_name or "the agent").strip() or "the agent"
    direction = normalize_call_direction(call_direction)
    tcase = normalize_training_case(training_case)

    # Defense-in-depth: legacy Training Hub start-session omitted org_id.
    # Resolve from profile so the Kia pilot gate cannot silently stay off.
    org_id = organization_id
    if org_id is None:
        from app.features.company_dna.voice_dna_context import organization_id_for_user

        org_id = organization_id_for_user(user_id)

    engine = TrainingEngine(token=token)
    meta = session_metadata_from_predefined(
        scenario,
        call_direction=direction,
        training_case=tcase,
        user_name=user_name,
        difficulty=difficulty,
        customer_personality=customer_personality,
        customer_gender=customer_gender,
        customer_mood=customer_mood,
        situation=situation,
        ambient_setting=ambient_setting,
        ambient_enabled=ambient_enabled,
        ambient_layers=ambient_layers,
        ringtone_enabled=ringtone_enabled,
        call_scope=call_scope,
        call_setup=call_setup,
    )
    if org_id is not None:
        from app.features.company_dna.voice_dna_context import stamp_voice_dna_metadata
        from training_hub.kia_hidden_buyer import maybe_stamp_hidden_buyer_profile

        meta = stamp_voice_dna_metadata(
            meta,
            org_id,
            focus_area_id=dna_focus_id,
        )
        meta = maybe_stamp_hidden_buyer_profile(
            meta,
            org_id,
            is_automobile=scenario.industry == Industry.AUTOMOBILE,
        )
        from app.voice.roleplay_guidelines import load as load_guidelines, stamp as stamp_guidelines

        meta = stamp_guidelines(meta, load_guidelines(org_id))
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(user_id),
            persona_id=None,
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise RuntimeError("Failed to create training session")

    # No DB persona row — voice agent resolves prospect from session metadata at connect time.
    return str(created.id), scenario.id
