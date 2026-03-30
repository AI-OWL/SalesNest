from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Optional

from training_hub.models.scenario import (
    Difficulty,
    EmotionalProfile,
    FocusArea,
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
    )


def _load_rows() -> list[dict[str, Any]]:
    path = Path(__file__).with_name("scenario_catalog.json")
    if not path.exists():
        raise FileNotFoundError(f"Missing scenario catalog: {path}")
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError("scenario_catalog.json must be a JSON array")
    return raw


ALL_SCENARIOS: list[PredefinedScenario] = [_row_to_scenario(r) for r in _load_rows()]


def get_scenarios_by_focus(focus_area: FocusArea) -> list[PredefinedScenario]:
    return [s for s in ALL_SCENARIOS if s.focus_area == focus_area]


def get_scenario_by_id(scenario_id: str) -> Optional[PredefinedScenario]:
    return next((s for s in ALL_SCENARIOS if s.id == scenario_id), None)
