from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path
from typing import Any, Optional

from training_hub.models.scenario import (
    Difficulty,
    EmotionalProfile,
    FocusArea,
    FrustrationConfig,
    Industry,
    PersonalityType,
    PredefinedScenario,
    ScenarioObjection,
    VoiceDirectives,
)

_FOCUS = {
    "res": FocusArea.RESIDENTIAL,
    "com": FocusArea.COMMERCIAL,
    "who": FocusArea.WHOLESALER,
    "inv": FocusArea.INVESTOR,
    "refi": FocusArea.RE_FINANCE,
}
_DIFF = {"easy": Difficulty.EASY, "med": Difficulty.MEDIUM, "hard": Difficulty.HARD}
_DISC = {
    "I": PersonalityType.INFLUENTIAL,
    "S": PersonalityType.STEADY,
    "D": PersonalityType.DOMINANT,
    "C": PersonalityType.CONSCIENTIOUS,
}


def _obj(text: str, otype: str = "need", diff: Difficulty = Difficulty.MEDIUM) -> ScenarioObjection:
    return ScenarioObjection(
        trigger_phrase="(natural conversation)",
        objection_text=text,
        objection_type=otype,
        difficulty=diff,
    )


def _parse_sector_tags(d: dict[str, Any]) -> tuple[str, ...]:
    raw = d.get("sector_tags") or d.get("sectors")
    if isinstance(raw, list) and raw:
        return tuple(str(x).strip().lower() for x in raw if str(x).strip())
    return ("real_estate", "general")


def _row_to_scenario(d: dict[str, Any]) -> PredefinedScenario:
    ep = d["ep"]
    vd = d["vd"]
    return PredefinedScenario(
        id=d["id"],
        title=d["title"],
        industry=Industry.REAL_ESTATE,
        focus_area=_FOCUS[d["focus"]],
        difficulty=_DIFF[d["diff"]],
        personality_type=_DISC[d["disc"]],
        persona_name=d["name"],
        persona_age=d.get("age"),
        persona_gender=d["gender"],
        card_description=d["card"],
        situation_brief=d["brief"],
        user_role=d["urole"],
        persona_role=d["prole"],
        goals=list(d["goals"]),
        win_conditions=list(d["wins"]),
        fail_conditions=list(d["fails"]),
        emotional_profile=EmotionalProfile(
            valence=ep[0],
            arousal=ep[1],
            dominance=ep[2],
            anxiety_level=ep[3],
            trust_baseline=ep[4],
            urgency=ep[5],
            emotional_volatility=ep[6],
            primary_emotion=ep[7],
            secondary_emotion=ep[8],
        ),
        voice_directives=VoiceDirectives(
            speech_rate_modifier=vd[0],
            pitch_tendency=vd[1],
            filler_frequency=vd[2],
            interrupts_user=vd[3],
            long_silences=vd[4],
            talks_over_emotions=vd[5],
            preferred_tts_voice=vd[6],
            gender=d["gender"],
        ),
        objections=[_obj(t, o) for t, o in d["objs"]],
        opening_line=d["opening"],
        knowledge_context=d["know"],
        topics_to_avoid=list(d["avoid"]),
        coaching_tips=list(d["tips"]),
        estimated_duration_minutes=int(d["dur"]),
        tags=list(d["tags"]),
        sector_tags=_parse_sector_tags(d),
    )


_FRUSTRATION_BY_ID: dict[str, FrustrationConfig] = {
    "top-dollar-two-weeks-seller": FrustrationConfig(
        initial_score=20.0,
        max_score=85.0,
        primary_trigger="weak_value_prop",
        hair_trigger_topics=["commission", "zillow", "market time", "staging"],
        slow_burn=False,
        recoverable=True,
        frustration_persona_notes=(
            "James shows frustration by cutting you off mid-sentence and returning to his number. "
            "He gets louder, not quieter. He uses short declarative statements: 'Not good enough.' "
            "'That doesn't work.' 'Next.'"
        ),
    ),
    "contract-clause-seller": FrustrationConfig(
        initial_score=5.0,
        max_score=70.0,
        primary_trigger="generic_response",
        hair_trigger_topics=["dual agency", "commission", "indemnification", "section 4"],
        slow_burn=True,
        recoverable=True,
        frustration_persona_notes=(
            "Claire shows frustration through precision — she stops volunteering information and "
            "demands specificity. She says 'That's not what I asked' and quotes your previous answer "
            "back at you. She does not raise her voice. She just becomes colder and shorter."
        ),
    ),
    "analytical-buyer-due-diligence": FrustrationConfig(
        initial_score=10.0,
        max_score=65.0,
        primary_trigger="generic_response",
        hair_trigger_topics=["foundation", "HOA", "permit", "comp", "price per square foot"],
        slow_burn=True,
        recoverable=True,
        frustration_persona_notes=(
            "Raj shows frustration by asking increasingly specific questions that are harder to answer — "
            "his way of exposing gaps. He will say 'You mentioned X earlier — that contradicts what you "
            "just said.' He does not get loud, he gets forensic."
        ),
    ),
    "skeptical-cfo": FrustrationConfig(
        initial_score=25.0,
        max_score=80.0,
        primary_trigger="overselling",
        hair_trigger_topics=["appreciation", "investment", "ROI", "up and coming", "trust me"],
        slow_burn=False,
        recoverable=True,
        frustration_persona_notes=(
            "Patricia's frustration looks like professional withdrawal. She stops asking questions. "
            "She says things like 'I see' and 'Noted' without engaging. Her final warning is: "
            "'I need to think about whether this is a good use of my time.'"
        ),
    ),
    "busy-vp": FrustrationConfig(
        initial_score=30.0,
        max_score=100.0,
        primary_trigger="time_waste",
        hair_trigger_topics=["schedule", "time", "just quickly", "one more thing"],
        slow_burn=False,
        recoverable=True,
        frustration_persona_notes=(
            "Sarah's frustration is purely about time. She cuts off tangents immediately: "
            "'Stop — get to the point.' If you don't hook her in 60 seconds she says 'I have to go' and means it."
        ),
    ),
    "corporate-relocation-buyer": FrustrationConfig(
        initial_score=15.0,
        max_score=90.0,
        primary_trigger="commitment_dodge",
        hair_trigger_topics=["process", "paperwork", "timeline", "relocation package"],
        slow_burn=False,
        recoverable=True,
        frustration_persona_notes=(
            "Jake shows frustration by comparing you to competing agents out loud: "
            "'The other agent I met gave me a direct answer on this.' He is not rude — he is transactional. "
            "His version of hostile is simply going silent and moving on to the next agent."
        ),
    ),
}


def _load_rows() -> list[dict[str, Any]]:
    path = Path(__file__).with_name("scenario_catalog.json")
    if not path.exists():
        raise FileNotFoundError(f"Missing scenario catalog: {path}")
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError("scenario_catalog.json must be a JSON array")
    return raw


def _load_cross_sector_rows() -> list[dict[str, Any]]:
    path = Path(__file__).with_name("cross_sector_scenarios.json")
    if not path.is_file():
        return []
    raw = json.loads(path.read_text(encoding="utf-8"))
    return raw if isinstance(raw, list) else []


def _load_all_scenarios() -> list[PredefinedScenario]:
    out: list[PredefinedScenario] = []
    for r in _load_rows():
        s = _row_to_scenario(r)
        fc = _FRUSTRATION_BY_ID.get(s.id)
        if fc:
            s = replace(s, frustration_config=fc)
        out.append(s)
    for r in _load_cross_sector_rows():
        if isinstance(r, dict) and r.get("id"):
            out.append(_row_to_scenario(r))
    return out


ALL_SCENARIOS: list[PredefinedScenario] = _load_all_scenarios()


def get_scenarios_by_focus(focus_area: FocusArea) -> list[PredefinedScenario]:
    return [s for s in ALL_SCENARIOS if s.focus_area == focus_area]


def get_scenario_by_id(scenario_id: str) -> Optional[PredefinedScenario]:
    return next((s for s in ALL_SCENARIOS if s.id == scenario_id), None)
