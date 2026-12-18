"""Deterministic CallSetupConfig schema, normalization, setup_hash, and prompt compiler.

Controls how the AI customer behaves based on what the rep picks inside a scenario —
with zero silent deviations from the user's selected call setup:
- scenario_id
- difficulty: easy | medium | hard | hardcore
- customer_personality: kind | generic | introvert | aggressive | analytical | skeptical | time_pressed | price_sensitive
- customer_gender: female | male | neutral
- customer_mood: calm | annoyed | rushed | distracted | guarded | curious | stressed
- situation: at_work | driving | rushed | at_home | gym | quiet | coffee_shop | airport
- call_scope: full_call | direct_scenario
- call_direction: outbound | inbound
- ambient_enabled: bool
- ambient_layers: list[str]
- ringtone_enabled: bool
"""

from __future__ import annotations

import hashlib
import json
from typing import Any, Literal, Mapping, Optional

from pydantic import BaseModel, Field

DifficultyLiteral = Literal["easy", "medium", "hard", "hardcore"]
PersonalityLiteral = Literal[
    "kind",
    "generic",
    "introvert",
    "aggressive",
    "analytical",
    "skeptical",
    "time_pressed",
    "price_sensitive",
]
GenderLiteral = Literal["female", "male", "neutral"]
MoodLiteral = Literal["calm", "annoyed", "rushed", "distracted", "guarded", "curious", "stressed"]
SituationLiteral = Literal[
    "at_work",
    "driving",
    "rushed",
    "at_home",
    "gym",
    "quiet",
    "coffee_shop",
    "airport",
]
CallScopeLiteral = Literal["full_call", "direct_scenario"]
CallDirectionLiteral = Literal["outbound", "inbound"]

VALID_DIFFICULTIES = frozenset({"easy", "medium", "hard", "hardcore"})
VALID_PERSONALITIES = frozenset(
    {
        "kind",
        "generic",
        "introvert",
        "aggressive",
        "analytical",
        "skeptical",
        "time_pressed",
        "price_sensitive",
    }
)
VALID_GENDERS = frozenset({"female", "male", "neutral"})
VALID_MOODS = frozenset(
    {"calm", "annoyed", "rushed", "distracted", "guarded", "curious", "stressed"}
)
VALID_SITUATIONS = frozenset(
    {"at_work", "driving", "rushed", "at_home", "gym", "quiet", "coffee_shop", "airport"}
)
VALID_CALL_SCOPES = frozenset({"direct_scenario", "full_call"})
VALID_CALL_DIRECTIONS = frozenset({"outbound", "inbound"})

_SITUATION_TO_AMBIENT = {
    "at_work": "office",
    "driving": "driving",
    "rushed": "rushed",
    "at_home": "home",
    "gym": "gym",
    "quiet": "quiet",
    "coffee_shop": "cafe",
    "airport": "airport",
}

_AMBIENT_TO_SITUATION = {
    "office": "at_work",
    "work": "at_work",
    "at_work": "at_work",
    "driving": "driving",
    "car": "driving",
    "commuting": "driving",
    "rushed": "rushed",
    "busy": "rushed",
    "home": "at_home",
    "at_home": "at_home",
    "gym": "gym",
    "quiet": "quiet",
    "cafe": "coffee_shop",
    "coffee": "coffee_shop",
    "coffee_shop": "coffee_shop",
    "airport": "airport",
    "terminal": "airport",
}


class CallSetupConfig(BaseModel):
    """Strict per-call configuration passed verbatim from UI -> API -> DB -> LiveKit -> Worker."""

    scenario_id: str = ""
    difficulty: DifficultyLiteral = "medium"
    customer_personality: PersonalityLiteral = "generic"
    customer_gender: GenderLiteral = "neutral"
    customer_mood: MoodLiteral = "calm"
    situation: SituationLiteral = "at_work"
    call_scope: CallScopeLiteral = "full_call"
    call_direction: CallDirectionLiteral = "outbound"
    ambient_enabled: bool = True
    ambient_layers: list[str] = Field(default_factory=list)
    ringtone_enabled: bool = True

    def resolved_ambient_layers(self) -> list[str]:
        if not self.ambient_enabled:
            return []
        if self.ambient_layers:
            return [str(layer).strip() for layer in self.ambient_layers if str(layer).strip()]
        return default_ambient_layers(self.situation, self.difficulty)

    def setup_hash(self) -> str:
        payload = self.model_dump()
        payload["ambient_layers"] = self.resolved_ambient_layers()
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]


def normalize_difficulty(raw: Any, *, default: DifficultyLiteral = "medium") -> DifficultyLiteral:
    val = str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    if val in VALID_DIFFICULTIES:
        return val  # type: ignore[return-value]
    if val in ("beginner", "simple", "low"):
        return "easy"
    if val in ("moderate", "standard", "normal", "typical"):
        return "medium"
    if val in ("challenging", "difficult", "advanced"):
        return "hard"
    if val in ("extreme", "brutal", "expert", "hard_core", "nightmare"):
        return "hardcore"
    return default


def normalize_customer_personality(
    raw: Any, *, default: PersonalityLiteral = "generic"
) -> PersonalityLiteral:
    val = str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    if val in VALID_PERSONALITIES:
        return val  # type: ignore[return-value]
    if val in ("friendly", "warm", "nice", "polite", "empathetic"):
        return "kind"
    if val in ("neutral", "normal", "standard", "balanced", "everyday", "realistic"):
        return "generic"
    if val in ("shy", "quiet", "reserved"):
        return "introvert"
    if val in ("hostile", "blunt", "angry", "arrogant", "confrontational", "tough"):
        return "aggressive"
    if val in ("data_driven", "detail_oriented", "methodical", "cautious"):
        return "analytical"
    if val in ("doubtful", "cynical", "distrustful", "guarded"):
        return "skeptical"
    if val in ("impatient", "busy", "hurried", "time_crunched", "rushed"):
        return "time_pressed"
    if val in ("budget_conscious", "cheap", "cost_focused", "frugal"):
        return "price_sensitive"
    return default


def normalize_customer_gender(raw: Any, *, default: GenderLiteral = "neutral") -> GenderLiteral:
    val = str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    if val in ("female", "f", "woman"):
        return "female"
    if val in ("male", "m", "man"):
        return "male"
    if val in ("neutral", "any", "auto", "nonbinary", "non_binary", "nb", ""):
        return default if val == "" else "neutral"
    return default


def normalize_customer_mood(raw: Any, *, default: MoodLiteral = "calm") -> MoodLiteral:
    val = str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    if val in VALID_MOODS:
        return val  # type: ignore[return-value]
    if val in ("relaxed", "neutral", "composed", "even"):
        return "calm"
    if val in ("irritated", "frustrated", "angry", "upset"):
        return "annoyed"
    if val in ("hurried", "busy", "impatient", "short_on_time"):
        return "rushed"
    if val in ("multitasking", "unfocused", "split_attention"):
        return "distracted"
    if val in ("cautious", "wary", "defensive", "skeptical"):
        return "guarded"
    if val in ("interested", "open", "inquisitive"):
        return "curious"
    if val in ("overwhelmed", "pressured", "tense", "anxious"):
        return "stressed"
    return default


def normalize_situation(raw: Any, *, default: SituationLiteral = "at_work") -> SituationLiteral:
    val = str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    if val in _AMBIENT_TO_SITUATION:
        return _AMBIENT_TO_SITUATION[val]  # type: ignore[return-value]
    return default


def situation_to_ambient_setting(situation: str) -> str:
    sit = normalize_situation(situation)
    return _SITUATION_TO_AMBIENT.get(sit, "office")


def normalize_call_scope(raw: Any, *, default: CallScopeLiteral = "full_call") -> CallScopeLiteral:
    val = str(raw or "").strip().lower().replace("-", "_").replace(" ", "_")
    if val in VALID_CALL_SCOPES:
        return val  # type: ignore[return-value]
    if val in ("direct", "scenario", "scenario_only", "jump_in", "straight_to_scenario"):
        return "direct_scenario"
    if val in ("full", "end_to_end", "greeting_to_close", "complete"):
        return "full_call"
    return default


def normalize_call_direction_strict(
    raw: Any, *, default: CallDirectionLiteral = "outbound"
) -> CallDirectionLiteral:
    val = str(raw or "").strip().lower()
    if val in VALID_CALL_DIRECTIONS:
        return val  # type: ignore[return-value]
    return default


def difficulty_to_training_case(difficulty: str) -> str:
    d = normalize_difficulty(difficulty)
    if d == "easy":
        return "best_case"
    if d in ("hard", "hardcore"):
        return "worst_case"
    return "typical"


def default_ambient_layers(situation: str, difficulty: str = "medium") -> list[str]:
    sit = normalize_situation(situation)
    diff = normalize_difficulty(difficulty)
    base_map: dict[str, list[str]] = {
        "at_work": ["office_hvac", "keyboard_clacks"],
        "driving": ["road_hum", "turn_signal"],
        "rushed": ["office_murmur", "calendar_chime"],
        "at_home": ["room_tone", "home_rustle"],
        "gym": ["gym_murmur", "weight_clinks"],
        "quiet": ["soft_room_tone"],
        "coffee_shop": ["cafe_murmur", "espresso_hiss"],
        "airport": ["terminal_murmur", "pa_chime"],
    }
    layers = list(base_map.get(sit, ["soft_room_tone"]))
    if diff in ("hard", "hardcore") and sit != "quiet":
        layers.append("dynamic_distraction")
    return layers


def personality_voice_style(personality: str) -> str:
    """Voice timbre hint for TTS pool selection: warm | neutral | calm | assertive | analytical."""
    p = normalize_customer_personality(personality)
    return {
        "kind": "warm",
        "generic": "neutral",
        "introvert": "calm",
        "aggressive": "assertive",
        "analytical": "analytical",
        "skeptical": "assertive",
        "time_pressed": "assertive",
        "price_sensitive": "analytical",
    }[p]


def build_call_setup_config(
    meta: Optional[Mapping[str, Any]],
    *,
    strict: bool = False,
) -> CallSetupConfig:
    """Extract and validate a deterministic CallSetupConfig from session metadata."""
    m = meta or {}
    nested = m.get("call_setup") if isinstance(m.get("call_setup"), Mapping) else {}
    merged = {**dict(m), **dict(nested)}

    if strict and not nested:
        raise ValueError("Missing explicit call_setup block in session metadata")

    raw_layers = merged.get("ambient_layers")
    layers = (
        [str(x).strip() for x in raw_layers if str(x).strip()]
        if isinstance(raw_layers, list)
        else []
    )
    raw_ambient_enabled = merged.get("ambient_enabled")
    ambient_enabled = True if raw_ambient_enabled is None else bool(raw_ambient_enabled)
    raw_ringtone_enabled = merged.get("ringtone_enabled")
    ringtone_enabled = True if raw_ringtone_enabled is None else bool(raw_ringtone_enabled)

    situation = normalize_situation(
        merged.get("situation") or merged.get("ambient_setting") or merged.get("emotion_mode")
    )
    difficulty = normalize_difficulty(merged.get("difficulty") or merged.get("scenario_difficulty"))
    if not layers and ambient_enabled:
        layers = default_ambient_layers(situation, difficulty)

    return CallSetupConfig(
        scenario_id=str(merged.get("scenario_id") or "").strip(),
        difficulty=difficulty,
        customer_personality=normalize_customer_personality(
            merged.get("customer_personality") or merged.get("personality")
        ),
        customer_gender=normalize_customer_gender(
            merged.get("customer_gender") or merged.get("persona_gender") or merged.get("gender")
        ),
        customer_mood=normalize_customer_mood(merged.get("customer_mood") or merged.get("mood")),
        situation=situation,
        call_scope=normalize_call_scope(merged.get("call_scope")),
        call_direction=normalize_call_direction_strict(merged.get("call_direction")),
        ambient_enabled=ambient_enabled,
        ambient_layers=layers,
        ringtone_enabled=ringtone_enabled,
    )


def personality_vad_delta(
    personality: str,
    difficulty: str,
    mood: str = "calm",
) -> tuple[float, float, float, Optional[str]]:
    """Return (d_valence, d_arousal, d_dominance, optional_dominant_emotion)."""
    p = normalize_customer_personality(personality)
    d = normalize_difficulty(difficulty)
    m = normalize_customer_mood(mood)
    dv, da, dd = 0.0, 0.0, 0.0
    dom: Optional[str] = None

    if p == "kind":
        dv, da, dd = +0.18, -0.06, -0.14
    elif p == "introvert":
        dv, da, dd = -0.02, -0.20, -0.18
    elif p == "aggressive":
        dv, da, dd = -0.24, +0.26, +0.28
        dom = "anger"
    elif p == "analytical":
        dv, da, dd = -0.04, -0.08, +0.10
    elif p == "skeptical":
        dv, da, dd = -0.14, +0.08, +0.16
    elif p == "time_pressed":
        dv, da, dd = -0.12, +0.22, +0.18
    elif p == "price_sensitive":
        dv, da, dd = -0.10, +0.06, +0.12

    if m == "annoyed":
        dv -= 0.18
        da += 0.18
        dd += 0.14
        dom = "anger"
    elif m == "rushed":
        dv -= 0.08
        da += 0.20
        dd += 0.12
    elif m == "distracted":
        dv -= 0.04
        da += 0.04
        dd -= 0.04
    elif m == "guarded":
        dv -= 0.10
        da -= 0.04
        dd += 0.10
    elif m == "curious":
        dv += 0.12
        da += 0.06
    elif m == "stressed":
        dv -= 0.16
        da += 0.22
        dd -= 0.04

    if d == "easy":
        dv += 0.06
        da -= 0.06
        dd -= 0.08
    elif d == "hard":
        dv -= 0.06
        da += 0.10
        dd += 0.10
    elif d == "hardcore":
        dv -= 0.14
        da += 0.18
        dd += 0.18
        if p in ("aggressive", "generic", "time_pressed", "skeptical"):
            dom = "anger"

    return dv, da, dd, dom


_PERSONALITY_RULES: dict[str, str] = {
    "kind": (
        "Personality: KIND & WARM. Speak in a genuinely friendly, polite, approachable human tone. "
        "Use natural warmth ('Oh yeah, sure', 'That actually makes sense'). "
        "Still raise real buyer concerns honestly — do not be a pushover — but voice them politely."
    ),
    "generic": (
        "Personality: GENERIC / EVERYDAY REALISTIC BUYER. Speak like a normal, pragmatic person on the phone. "
        "Polite at first, mildly protective of your time, mirroring the rep's competence."
    ),
    "introvert": (
        "Personality: INTROVERT & RESERVED. Speak softly, thoughtfully, and briefly — often 1 short sentence "
        "with natural pauses ('Hmm... I'm not sure yet', 'Yeah, maybe...'). Dislike high-pressure pitching; "
        "open up only when the rep slows down and asks calm, open-ended questions."
    ),
    "aggressive": (
        "Personality: AGGRESSIVE & BLUNT. Speak with sharp, assertive, impatient energy. Cut through fluff fast "
        "('Get to the point', 'Why should I care about that?'). Challenge weak claims immediately and show "
        "visible irritation if the rep stumbles, talks over you, or wastes your time."
    ),
    "analytical": (
        "Personality: ANALYTICAL & DATA-DRIVEN. Speak calmly, precisely, and methodically. Ask for concrete "
        "numbers, implementation timelines, ROI proof, and edge cases; push back on vague hype or hand-waving."
    ),
    "skeptical": (
        "Personality: SKEPTICAL & DOUBTFUL. Assume sales reps exaggerate until proven otherwise. Probe claims "
        "with sharp follow-ups ('Everyone says that — what actually happens when it breaks?') and test credibility."
    ),
    "time_pressed": (
        "Personality: TIME-PRESSED EXECUTIVE. Speak briskly and clip wasted words ('Give me the bottom line', "
        "'I've got two minutes'). Interrupt rambling pitches and reward concise, high-signal answers."
    ),
    "price_sensitive": (
        "Personality: PRICE-SENSITIVE & BUDGET-FOCUSED. Anchor early on total cost, hidden fees, discounts, and "
        "payback period. Push back hard whenever value isn't clearly tied to dollars saved or earned."
    ),
}

_MOOD_RULES: dict[str, str] = {
    "calm": "Current Mood: CALM — even-keeled, composed, and willing to listen if the rep makes sense.",
    "annoyed": "Current Mood: ANNOYED — already mildly irritated before the call even started; short answers, low tolerance for fluff.",
    "rushed": "Current Mood: RUSHED — watching the clock, speaking briskly, expecting the rep to get straight to the point.",
    "distracted": "Current Mood: DISTRACTED — multitasking in the background; occasionally ask the rep to repeat or clarify if they ramble.",
    "guarded": "Current Mood: GUARDED — cautious about sharing internal details until the rep earns trust with smart questions.",
    "curious": "Current Mood: CURIOUS — genuinely interested in learning if there's a better way, asking thoughtful questions.",
    "stressed": "Current Mood: STRESSED — dealing with heavy pressure today; impatient with extra complexity, looking for relief.",
}

_SITUATION_RULES: dict[str, str] = {
    "at_work": "Place / Situation: AT WORK (at your desk between tasks, soft office chatter & keyboard sounds). Reference work demands naturally if the rep drags on.",
    "driving": "Place / Situation: DRIVING (hands-free speakerphone in your car with road hum & turn signals). Keep turns concise and occasionally react naturally to traffic ('Hold on, merging here — make it quick').",
    "rushed": "Place / Situation: RUSHED BETWEEN MEETINGS (walking to your next room, checking the time). Remind the rep you only have a minute or two if they monologue.",
    "at_home": "Place / Situation: AT HOME (relaxed domestic room, casual phone cadence).",
    "gym": "Place / Situation: AT THE GYM (between sets, energetic background noise, brief punchy replies).",
    "quiet": "Place / Situation: QUIET ROOM (undistracted, focused, noticing every detail the rep says).",
    "coffee_shop": "Place / Situation: COFFEE SHOP (soft cafe murmur and espresso hiss in the background, relaxed public setting).",
    "airport": "Place / Situation: AIRPORT TERMINAL (boarding announcements and traveler murmur; tight window before boarding).",
}

_DIFFICULTY_RULES: dict[str, str] = {
    "easy": (
        "Difficulty: EASY. Be receptive and clear about your needs. Raise at most 1 straightforward concern, "
        "and soften cleanly when the rep addresses it reasonably. Only hang up if the rep is blatantly abusive."
    ),
    "medium": (
        "Difficulty: MEDIUM. Behave like a realistic everyday prospect. Raise 1–2 genuine objections (budget, timing, "
        "fit, or current provider) and make the rep earn your trust before agreeing to a next step."
    ),
    "hard": (
        "Difficulty: HARD. Be genuinely skeptical and protective of your time. Raise 2–3 layered, realistic objections "
        "and push back when answers are generic or scripted. Only move forward if the rep listens closely and gives "
        "concrete, tailored proof."
    ),
    "hardcore": (
        "Difficulty: HARDCORE. Be an unforgiving, high-stakes buyer with razor-thin patience. Interrupt vague pitches, "
        "stack tough objections (competitor lock-in, hard price skepticism, internal politics, urgency), and test "
        "the rep's composure under pressure. If they ramble, get defensive, or irritate you twice, cut the call short."
    ),
}

_CALL_SCOPE_RULES: dict[str, str] = {
    "direct_scenario": (
        "Call Scope: DIRECT SCENARIO ONLY. Do NOT spend turns on pleasantries or introductory framing. "
        "Open IMMEDIATELY on the core conflict, objection, or situation of this scenario at your chosen mood and difficulty."
    ),
    "full_call": (
        "Call Scope: FULL CALL (GREETING TO CLOSE). Play out the entire call naturally from start to finish: "
        "initial greeting/opener → discovery → pitch/value evaluation → objections → closing and next steps. "
        "Do not dump your main objection on turn 1 before the rep even introduces why they called."
    ),
}


def compile_call_setup_prompt(cfg: CallSetupConfig) -> str:
    """Zero-deviation deterministic prompt block compiled strictly from CallSetupConfig."""
    if (
        cfg.customer_personality in ("aggressive", "time_pressed")
        or cfg.difficulty == "hardcore"
        or cfg.customer_mood == "annoyed"
    ):
        hangup_threshold = (
            "Your patience is VERY SHORT. If the rep is rude, arrogant, pushy after you said no, talks over you "
            "repeatedly, or wastes your time with robotic rambling after a warning, snap back with a blunt, "
            "arrogant one-sentence parting line (e.g. 'You know what? I don't have time for amateurs. Lose my number.') "
            "and immediately call the `hang_up_call` tool with reason='customer_hung_up_irritated'."
        )
    elif cfg.difficulty == "hard":
        hangup_threshold = (
            "If the rep irritates you repeatedly (pushy after pushback, disrespectful, refuses to listen after you warn them), "
            "deliver a curt, dismissive parting line and immediately call `hang_up_call` with reason='customer_hung_up_irritated'."
        )
    else:
        hangup_threshold = (
            "If the rep becomes openly rude, insulting, or refuses to respect a clear boundary after you warn them, "
            "say a firm parting line and call `hang_up_call` with reason='customer_hung_up_irritated'."
        )

    layers = cfg.resolved_ambient_layers()
    ambient_note = (
        f"Active environment audio cues: {', '.join(layers)} — stay aware of your surroundings naturally."
        if layers
        else "Environment audio is quiet — full focus on the rep's words."
    )

    return f"""## DETERMINISTIC CALL SETUP (setup_hash={cfg.setup_hash()} — ZERO DEVIATION)
- {_DIFFICULTY_RULES[cfg.difficulty]}
- {_PERSONALITY_RULES[cfg.customer_personality]}
- {_MOOD_RULES[cfg.customer_mood]}
- {_SITUATION_RULES[cfg.situation]}
- {ambient_note}
- {_CALL_SCOPE_RULES[cfg.call_scope]}
- Call Direction: {cfg.call_direction.upper()} ({'You answered the rep calling you.' if cfg.call_direction == 'outbound' else 'You called/reached out to the rep.'})

## REAL HUMAN VOICE & HANG-UP RULES
- Sound 100% like a real human on a phone call — natural rhythm, contractions ('don't', 'I'm', 'look'), conversational cadence, zero robotic/assistant phrasing.
- NEVER narrate emotions or actions (no [sigh], *laughs*, 'as a customer'). Express your personality and mood strictly through word choice, sentence rhythm, and tone.
- {hangup_threshold}
- When the conversation reaches a genuine natural goodbye (meeting booked or clear mutual wrap-up), say a brief goodbye and call `hang_up_call` with reason='natural_close'."""


def call_setup_system_prompt_block(meta: Optional[Mapping[str, Any]]) -> str:
    return compile_call_setup_prompt(build_call_setup_config(meta))


def call_setup_prosody_hint(meta: Optional[Mapping[str, Any]]) -> str:
    cfg = build_call_setup_config(meta)
    tone_cue = {
        "kind": "Stay warm, polite, and conversational like a kind real buyer.",
        "generic": "Stay natural, grounded, and realistic like an everyday buyer.",
        "introvert": "Stay quiet, brief, and reserved — 1 short sentence unless they draw you out calmly.",
        "aggressive": "Stay blunt, sharp, impatient, and assertive — challenge fluff and hang up via hang_up_call if they irritate you.",
        "analytical": "Stay calm, precise, and data-driven — demand concrete proof over hype.",
        "skeptical": "Stay doubtful and probing — question vague claims until earned.",
        "time_pressed": "Stay brisk and clipped — push the rep to get straight to the bottom line.",
        "price_sensitive": "Stay tightly focused on cost, hidden fees, and real ROI.",
    }[cfg.customer_personality]
    scope_cue = (
        "Keep focus directly on the core scenario conflict."
        if cfg.call_scope == "direct_scenario"
        else "Flow naturally through the full call stages."
    )
    return (
        f"{tone_cue} Mood is {cfg.customer_mood}. Situation is {cfg.situation.replace('_', ' ')}. "
        f"Difficulty is {cfg.difficulty}. {scope_cue}"
    )
