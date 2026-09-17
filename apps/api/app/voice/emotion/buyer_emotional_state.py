"""
Buyer emotional-state model for Training Hub + Hatch module assessment voice.

Progression: GUARDED → NEUTRAL → OPEN → ENGAGED

State lives in training session_metadata during the call (updated each turn via
the LiveKit internal emotion-turn endpoint). The voice worker also keeps a
mirror in memory for logging.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Mapping, Optional, Sequence


class EmotionalState(str, Enum):
    GUARDED = "guarded"
    NEUTRAL = "neutral"
    OPEN = "open"
    ENGAGED = "engaged"


class TransitionDirection(str, Enum):
    UP = "up"
    DOWN = "down"
    HOLD = "hold"


class MomentEventType(str, Enum):
    RAPPORT_BUILT = "RAPPORT_BUILT"
    TRUST_SIGNAL = "TRUST_SIGNAL"
    PEAK_ENGAGEMENT = "PEAK_ENGAGEMENT"
    TRUST_BROKEN = "TRUST_BROKEN"
    PREMATURE_PUSH = "PREMATURE_PUSH"
    OBJECTION_HANDLED_WELL = "OBJECTION_HANDLED_WELL"
    OBJECTION_FUMBLED = "OBJECTION_FUMBLED"
    RECOVERY = "RECOVERY"


STATE_ORDER: tuple[EmotionalState, ...] = (
    EmotionalState.GUARDED,
    EmotionalState.NEUTRAL,
    EmotionalState.OPEN,
    EmotionalState.ENGAGED,
)

STATE_INDEX = {s: i for i, s in enumerate(STATE_ORDER)}

PEAK_SCORE = {
    EmotionalState.GUARDED: 0,
    EmotionalState.NEUTRAL: 25,
    EmotionalState.OPEN: 65,
    EmotionalState.ENGAGED: 100,
}

MOMENT_SCORE_DELTA = {
    MomentEventType.RAPPORT_BUILT: 5,
    MomentEventType.TRUST_SIGNAL: 0,
    MomentEventType.PEAK_ENGAGEMENT: 15,
    MomentEventType.TRUST_BROKEN: -15,
    MomentEventType.PREMATURE_PUSH: -10,
    MomentEventType.RECOVERY: 10,
    MomentEventType.OBJECTION_HANDLED_WELL: 5,
    MomentEventType.OBJECTION_FUMBLED: -5,
}

# Signals the turn assessor may return (used by DISC transition rules).
SIGNAL_PITCH = "pitch"
SIGNAL_DISCOVERY = "discovery"
SIGNAL_OBJECTION_ACK = "objection_ack"
SIGNAL_OBJECTION_DISMISS = "objection_dismiss"
SIGNAL_CANNED = "canned"
SIGNAL_PREMATURE_PUSH = "premature_push"
SIGNAL_CALLBACK_REF = "callback_ref"
SIGNAL_SOCIAL_PROOF = "social_proof"
SIGNAL_PAIN_POINT = "pain_point"
SIGNAL_DATA_PROOF = "data_proof"
SIGNAL_BUSINESS_VALUE = "business_value"
SIGNAL_TRANSACTIONAL = "transactional"
SIGNAL_QUESTION_FLOOD = "question_flood"


def normalize_state(
    value: Any, *, default: EmotionalState = EmotionalState.NEUTRAL
) -> EmotionalState:
    if isinstance(value, EmotionalState):
        return value
    raw = str(value or "").strip().lower()
    for s in EmotionalState:
        if s.value == raw or s.name.lower() == raw:
            return s
    return default


def normalize_disc(value: Any) -> str:
    raw = str(value or "").strip().upper()
    if raw in ("D", "DOMINANT"):
        return "D"
    if raw in ("I", "INFLUENTIAL"):
        return "I"
    if raw in ("S", "STEADY"):
        return "S"
    if raw in ("C", "CONSCIENTIOUS"):
        return "C"
    return "S"


def normalize_difficulty(value: Any) -> str:
    """Return easy | medium | hard (default medium)."""
    raw = str(value or "").strip().lower()
    if raw in ("easy", "beginner", "e"):
        return "easy"
    if raw in ("hard", "advanced", "h"):
        return "hard"
    return "medium"


def recovery_window_turns(difficulty: str) -> int:
    """Turns after a drop within which an UP counts as RECOVERY."""
    d = normalize_difficulty(difficulty)
    if d == "easy":
        return 2
    if d == "hard":
        return 5
    return 3


def ups_required_for(difficulty: str, disc_type: str) -> int:
    """Consecutive UP signals needed to climb one level (max of difficulty + DISC)."""
    need = 2 if normalize_difficulty(difficulty) == "hard" else 1
    if normalize_disc(disc_type) == "S":
        need = max(need, 2)
    return need


def downs_required_for(difficulty: str) -> int:
    """Consecutive DOWN signals needed to drop one level."""
    return 2 if normalize_difficulty(difficulty) == "easy" else 1


def clamp_state(
    state: EmotionalState,
    *,
    floor: EmotionalState = EmotionalState.GUARDED,
    ceiling: EmotionalState = EmotionalState.ENGAGED,
) -> EmotionalState:
    i = max(STATE_INDEX[floor], min(STATE_INDEX[ceiling], STATE_INDEX[state]))
    return STATE_ORDER[i]


def shift_state(state: EmotionalState, delta: int) -> EmotionalState:
    i = STATE_INDEX[state] + delta
    i = max(0, min(len(STATE_ORDER) - 1, i))
    return STATE_ORDER[i]


def derive_scenario_base_state(
    *,
    call_direction: str = "outbound",
    training_case: str = "typical",
    scenario_type: Optional[str] = None,
) -> EmotionalState:
    """
    Scenario-type defaults before DISC modifiers:
    - cold / outbound → GUARDED
    - follow-up / inbound → NEUTRAL
    - demo follow-up → OPEN
    """
    st = str(scenario_type or "").strip().lower()
    direction = str(call_direction or "outbound").strip().lower()
    case = str(training_case or "typical").strip().lower()

    if st in ("demo_follow_up", "demo-follow-up", "demo"):
        return EmotionalState.OPEN
    if st in ("follow_up", "follow-up", "inbound"):
        return EmotionalState.NEUTRAL
    if st in ("cold", "cold_call", "cold-call"):
        return EmotionalState.GUARDED

    # Infer from training fields when scenario_type is absent.
    if case == "best_case":
        return EmotionalState.OPEN
    if direction == "inbound":
        return EmotionalState.NEUTRAL
    return EmotionalState.GUARDED


def apply_difficulty_initial_modifier(
    base: EmotionalState,
    difficulty: str,
    *,
    ceiling: EmotionalState = EmotionalState.ENGAGED,
) -> EmotionalState:
    """
    Difficulty starting modifiers (applied before DISC):
    - Easy: one level higher than scenario-type default
    - Medium: unchanged
    - Hard: always GUARDED regardless of scenario_type
    """
    d = normalize_difficulty(difficulty)
    if d == "hard":
        return clamp_state(EmotionalState.GUARDED, ceiling=ceiling)
    if d == "easy":
        return clamp_state(shift_state(base, 1), ceiling=ceiling)
    return clamp_state(base, ceiling=ceiling)


def apply_disc_initial_modifier(
    base: EmotionalState,
    disc_type: str,
    *,
    ceiling: EmotionalState = EmotionalState.ENGAGED,
) -> EmotionalState:
    """
    DISC starting modifiers:
    - D: one level lower (harder to crack)
    - I: one level higher (warmer)
    - S: default
    - C: always NEUTRAL regardless of scenario type
    """
    disc = normalize_disc(disc_type)
    if disc == "C":
        return clamp_state(EmotionalState.NEUTRAL, ceiling=ceiling)
    if disc == "D":
        return clamp_state(shift_state(base, -1), ceiling=ceiling)
    if disc == "I":
        return clamp_state(shift_state(base, 1), ceiling=ceiling)
    return clamp_state(base, ceiling=ceiling)


def derive_initial_emotional_state(
    *,
    call_direction: str = "outbound",
    training_case: str = "typical",
    disc_type: str = "S",
    scenario_type: Optional[str] = None,
    difficulty: str = "medium",
    assessment_mode: bool = False,
) -> EmotionalState:
    ceiling = EmotionalState.OPEN if assessment_mode else EmotionalState.ENGAGED
    base = derive_scenario_base_state(
        call_direction=call_direction,
        training_case=training_case,
        scenario_type=scenario_type,
    )
    base = apply_difficulty_initial_modifier(base, difficulty, ceiling=ceiling)
    return apply_disc_initial_modifier(base, disc_type, ceiling=ceiling)


@dataclass
class TurnAssessment:
    direction: TransitionDirection
    reason: str
    signals: list[str] = field(default_factory=list)


@dataclass
class MomentEvent:
    event_type: str
    turn_number: int
    trigger_text: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "event_type": self.event_type,
            "turn_number": int(self.turn_number),
            "trigger_text": (self.trigger_text or "")[:400],
        }


@dataclass
class EmotionRuntime:
    """In-memory / metadata mirror of buyer emotion for one call."""

    state: EmotionalState
    initial_state: EmotionalState
    disc_type: str = "S"
    difficulty: str = "medium"
    ceiling: EmotionalState = EmotionalState.ENGAGED
    turn_number: int = 0
    consecutive_up: int = 0
    consecutive_down: int = 0
    peak_state: EmotionalState = EmotionalState.GUARDED
    last_drop_turn: Optional[int] = None
    pending_objection: bool = False
    moment_events: list[MomentEvent] = field(default_factory=list)
    turn_log: list[dict[str, Any]] = field(default_factory=list)
    fired_event_types: set[str] = field(default_factory=set)

    def to_metadata_patch(self) -> dict[str, Any]:
        return {
            "emotional_state": self.state.value,
            "initial_emotional_state": self.initial_state.value,
            "emotion_disc_type": self.disc_type,
            "difficulty": self.difficulty,
            "emotion_difficulty": self.difficulty,
            "emotion_ceiling": self.ceiling.value,
            "emotion_turn_number": self.turn_number,
            "emotion_consecutive_up": self.consecutive_up,
            "emotion_consecutive_down": self.consecutive_down,
            "emotion_peak_state": self.peak_state.value,
            "emotion_last_drop_turn": self.last_drop_turn,
            "emotion_pending_objection": self.pending_objection,
            "moment_events": [e.to_dict() for e in self.moment_events],
            "emotion_turn_log": list(self.turn_log[-40:]),
        }

    @classmethod
    def from_metadata(cls, meta: Mapping[str, Any]) -> "EmotionRuntime":
        assessment = str(meta.get("mode") or "") == "hatch_module_assessment"
        ceiling = (
            normalize_state(meta.get("emotion_ceiling"), default=EmotionalState.OPEN)
            if assessment or str(meta.get("emotion_ceiling") or "").lower() == "open"
            else normalize_state(meta.get("emotion_ceiling"), default=EmotionalState.ENGAGED)
        )
        if assessment:
            ceiling = EmotionalState.OPEN
        disc = normalize_disc(meta.get("emotion_disc_type") or meta.get("disc_type") or "S")
        difficulty = normalize_difficulty(
            meta.get("emotion_difficulty") or meta.get("difficulty") or "medium"
        )
        initial = normalize_state(
            meta.get("initial_emotional_state") or meta.get("emotional_state"),
            default=derive_initial_emotional_state(
                call_direction=str(meta.get("call_direction") or "outbound"),
                training_case=str(meta.get("training_case") or "typical"),
                disc_type=disc,
                scenario_type=str(meta.get("scenario_type") or "") or None,
                difficulty=difficulty,
                assessment_mode=assessment,
            ),
        )
        state = normalize_state(meta.get("emotional_state"), default=initial)
        state = clamp_state(state, ceiling=ceiling)
        peak = normalize_state(meta.get("emotion_peak_state"), default=state)
        if STATE_INDEX[peak] < STATE_INDEX[state]:
            peak = state
        events: list[MomentEvent] = []
        for raw in meta.get("moment_events") or []:
            if not isinstance(raw, dict):
                continue
            et = str(raw.get("event_type") or "").strip()
            if not et:
                continue
            events.append(
                MomentEvent(
                    event_type=et,
                    turn_number=int(raw.get("turn_number") or 0),
                    trigger_text=str(raw.get("trigger_text") or ""),
                )
            )
        turn_log = [x for x in (meta.get("emotion_turn_log") or []) if isinstance(x, dict)]
        return cls(
            state=state,
            initial_state=initial,
            disc_type=disc,
            difficulty=difficulty,
            ceiling=ceiling,
            turn_number=int(meta.get("emotion_turn_number") or 0),
            consecutive_up=int(meta.get("emotion_consecutive_up") or 0),
            consecutive_down=int(meta.get("emotion_consecutive_down") or 0),
            peak_state=peak,
            last_drop_turn=(
                int(meta["emotion_last_drop_turn"])
                if meta.get("emotion_last_drop_turn") is not None
                else None
            ),
            pending_objection=bool(meta.get("emotion_pending_objection")),
            moment_events=events,
            turn_log=turn_log,
            fired_event_types={e.event_type for e in events},
        )


def _assessment_allows_up(assessment: TurnAssessment, disc: str) -> bool:
    signals = set(assessment.signals or [])
    if disc == "D":
        return SIGNAL_BUSINESS_VALUE in signals or SIGNAL_PAIN_POINT in signals
    if disc == "C":
        return SIGNAL_DATA_PROOF in signals or SIGNAL_SOCIAL_PROOF in signals
    if disc == "I":
        # Warmth helps I; cold/transactional blocks up.
        if SIGNAL_TRANSACTIONAL in signals and SIGNAL_DISCOVERY not in signals:
            return False
        return True
    return True  # S — consecutive-up handled separately


def _assessment_forces_down(assessment: TurnAssessment, disc: str) -> bool:
    signals = set(assessment.signals or [])
    if disc == "D" and (SIGNAL_PITCH in signals or SIGNAL_PREMATURE_PUSH in signals):
        return True
    if disc == "I" and SIGNAL_TRANSACTIONAL in signals and SIGNAL_DISCOVERY not in signals:
        return True
    return False


def resolve_transition(
    runtime: EmotionRuntime,
    assessment: TurnAssessment,
) -> EmotionalState:
    """Apply DISC + difficulty speed rules; at most one level change per turn."""
    disc = normalize_disc(runtime.disc_type)
    difficulty = normalize_difficulty(runtime.difficulty)
    direction = assessment.direction
    signals = set(assessment.signals or [])
    ups_need = ups_required_for(difficulty, disc)
    downs_need = downs_required_for(difficulty)

    if _assessment_forces_down(assessment, disc):
        direction = TransitionDirection.DOWN
    elif direction == TransitionDirection.UP and not _assessment_allows_up(assessment, disc):
        direction = TransitionDirection.HOLD

    if direction == TransitionDirection.DOWN or SIGNAL_OBJECTION_DISMISS in signals:
        runtime.consecutive_up = 0
        runtime.consecutive_down += 1
        if runtime.consecutive_down < downs_need:
            return runtime.state
        runtime.consecutive_down = 0
        return clamp_state(shift_state(runtime.state, -1), ceiling=runtime.ceiling)

    if direction == TransitionDirection.UP:
        runtime.consecutive_down = 0
        runtime.consecutive_up += 1
        if runtime.consecutive_up < ups_need:
            return runtime.state
        runtime.consecutive_up = 0
        return clamp_state(shift_state(runtime.state, 1), ceiling=runtime.ceiling)

    # HOLD — break both streaks
    runtime.consecutive_up = 0
    runtime.consecutive_down = 0
    return runtime.state


def _add_moment(
    runtime: EmotionRuntime,
    event_type: MomentEventType | str,
    turn_number: int,
    trigger_text: str,
    *,
    once: bool = False,
) -> None:
    et = event_type.value if isinstance(event_type, MomentEventType) else str(event_type)
    if once and et in runtime.fired_event_types:
        return
    runtime.moment_events.append(
        MomentEvent(event_type=et, turn_number=turn_number, trigger_text=trigger_text)
    )
    runtime.fired_event_types.add(et)


def detect_moment_events(
    runtime: EmotionRuntime,
    *,
    previous: EmotionalState,
    new_state: EmotionalState,
    assessment: TurnAssessment,
    turn_number: int,
    trigger_text: str,
) -> None:
    prev_i = STATE_INDEX[previous]
    new_i = STATE_INDEX[new_state]
    signals = set(assessment.signals or [])

    if previous == EmotionalState.GUARDED and new_i > prev_i:
        _add_moment(
            runtime,
            MomentEventType.RAPPORT_BUILT,
            turn_number,
            trigger_text,
            once=True,
        )

    if new_state == EmotionalState.OPEN and previous != EmotionalState.OPEN:
        if new_i > prev_i:
            _add_moment(
                runtime,
                MomentEventType.TRUST_SIGNAL,
                turn_number,
                trigger_text,
                once=True,
            )

    if new_state == EmotionalState.ENGAGED and previous != EmotionalState.ENGAGED:
        _add_moment(
            runtime,
            MomentEventType.PEAK_ENGAGEMENT,
            turn_number,
            trigger_text,
            once=True,
        )

    if SIGNAL_PREMATURE_PUSH in signals and previous == EmotionalState.GUARDED:
        _add_moment(
            runtime,
            MomentEventType.PREMATURE_PUSH,
            turn_number,
            trigger_text,
        )

    if runtime.pending_objection:
        if new_i >= prev_i and assessment.direction != TransitionDirection.DOWN:
            _add_moment(
                runtime,
                MomentEventType.OBJECTION_HANDLED_WELL,
                turn_number,
                trigger_text,
            )
        elif new_i < prev_i:
            _add_moment(
                runtime,
                MomentEventType.OBJECTION_FUMBLED,
                turn_number,
                trigger_text,
            )
        runtime.pending_objection = False

    # TRUST_BROKEN: current is two+ levels below peak reached this session
    if STATE_INDEX[runtime.peak_state] - new_i >= 2:
        _add_moment(
            runtime,
            MomentEventType.TRUST_BROKEN,
            turn_number,
            trigger_text,
            once=True,
        )

    if new_i < prev_i:
        runtime.last_drop_turn = turn_number
    elif (
        new_i > prev_i
        and runtime.last_drop_turn is not None
        and turn_number - runtime.last_drop_turn <= recovery_window_turns(runtime.difficulty)
    ):
        _add_moment(
            runtime,
            MomentEventType.RECOVERY,
            turn_number,
            trigger_text,
        )
        runtime.last_drop_turn = None


def apply_turn_assessment(
    runtime: EmotionRuntime,
    assessment: TurnAssessment,
    *,
    trigger_text: str = "",
) -> EmotionalState:
    """Update runtime for one rep turn. Returns the new emotional state."""
    runtime.turn_number += 1
    previous = runtime.state
    new_state = resolve_transition(runtime, assessment)
    detect_moment_events(
        runtime,
        previous=previous,
        new_state=new_state,
        assessment=assessment,
        turn_number=runtime.turn_number,
        trigger_text=trigger_text or assessment.reason,
    )
    runtime.state = new_state
    if STATE_INDEX[new_state] > STATE_INDEX[runtime.peak_state]:
        runtime.peak_state = new_state
    runtime.turn_log.append(
        {
            "turn": runtime.turn_number,
            "direction": assessment.direction.value,
            "from": previous.value,
            "to": new_state.value,
            "reason": (assessment.reason or "")[:300],
            "signals": list(assessment.signals or [])[:12],
            "difficulty": runtime.difficulty,
            "consecutive_up": runtime.consecutive_up,
            "consecutive_down": runtime.consecutive_down,
        }
    )
    return new_state


def mark_buyer_objection(runtime: EmotionRuntime, buyer_text: str) -> None:
    """Heuristic: if the buyer raised pushback, flag for next-turn objection moments."""
    t = (buyer_text or "").lower()
    markers = (
        "not interested",
        "too expensive",
        "no budget",
        "send me",
        "already have",
        "not a good time",
        "don't need",
        "happy with",
        "call me later",
        "not sure",
        "concern",
        "worried",
        "skeptical",
    )
    if any(m in t for m in markers):
        runtime.pending_objection = True


def stamp_emotion_metadata(
    meta: dict[str, Any],
    *,
    disc_type: str,
    call_direction: str = "outbound",
    training_case: str = "typical",
    scenario_type: Optional[str] = None,
    difficulty: Optional[str] = None,
    assessment_mode: bool = False,
) -> dict[str, Any]:
    """Derive and write initial emotion fields onto session metadata (once)."""
    out = dict(meta)
    diff = normalize_difficulty(
        difficulty
        if difficulty is not None
        else (out.get("emotion_difficulty") or out.get("difficulty") or "medium")
    )
    # Keep difficulty on the session even when emotion was already stamped.
    out["difficulty"] = out.get("difficulty") or diff
    out["emotion_difficulty"] = diff

    # First-class scenario_type: prefer explicit arg, else keep existing, else classify.
    resolved_stype = (
        str(scenario_type).strip() if scenario_type else str(out.get("scenario_type") or "").strip()
    )
    if not resolved_stype:
        resolved_stype = classify_scenario_type(
            call_direction=call_direction or str(out.get("call_direction") or "outbound"),
            title=str(out.get("scenario_title") or out.get("title") or ""),
            tags=out.get("scenario_tags") or out.get("tags"),
            description=str(out.get("scenario_description") or out.get("situation_brief") or ""),
            situation_kind=(
                str((out.get("brief") or {}).get("situation_kind") or "")
                if isinstance(out.get("brief"), dict)
                else ""
            ),
            situation_title=(
                str((out.get("brief") or {}).get("situation_title") or "")
                if isinstance(out.get("brief"), dict)
                else ""
            ),
        )
    out["scenario_type"] = resolved_stype

    if out.get("emotional_state") and out.get("initial_emotional_state"):
        return out
    disc = normalize_disc(disc_type or out.get("disc_type") or "S")
    initial = derive_initial_emotional_state(
        call_direction=call_direction or str(out.get("call_direction") or "outbound"),
        training_case=training_case or str(out.get("training_case") or "typical"),
        disc_type=disc,
        scenario_type=resolved_stype,
        difficulty=diff,
        assessment_mode=assessment_mode or str(out.get("mode") or "") == "hatch_module_assessment",
    )
    ceiling = (
        EmotionalState.OPEN
        if (assessment_mode or str(out.get("mode") or "") == "hatch_module_assessment")
        else EmotionalState.ENGAGED
    )
    out["disc_type"] = disc
    out["emotion_disc_type"] = disc
    out["initial_emotional_state"] = initial.value
    out["emotional_state"] = initial.value
    out["emotion_ceiling"] = ceiling.value
    out["emotion_peak_state"] = initial.value
    out["emotion_turn_number"] = 0
    out["emotion_consecutive_up"] = 0
    out["emotion_consecutive_down"] = 0
    out["moment_events"] = list(out.get("moment_events") or [])
    out["emotion_turn_log"] = list(out.get("emotion_turn_log") or [])
    return out


def score_emotional_handling(
    *,
    initial_state: EmotionalState,
    peak_state: EmotionalState,
    final_state: EmotionalState,
    turn_log: Sequence[Mapping[str, Any]],
    moment_events: Sequence[Mapping[str, Any] | MomentEvent],
) -> dict[str, Any]:
    """
    Emotional Handling dimension (0–100) from state trajectory + moment events.
    Does not replace other scoring dimensions.
    """
    peak_component = PEAK_SCORE.get(peak_state, 0)

    # Trajectory: end vs start, plus dwell-weighted average level.
    start_i = STATE_INDEX[initial_state]
    end_i = STATE_INDEX[final_state]
    net = end_i - start_i
    # Map net (-3..+3) → 0..100 centered at 50
    trajectory_net = max(0, min(100, int(50 + net * 16)))

    dwell = {s.value: 0 for s in EmotionalState}
    if turn_log:
        for row in turn_log:
            to = normalize_state(row.get("to"), default=initial_state)
            dwell[to.value] = dwell.get(to.value, 0) + 1
        total = sum(dwell.values()) or 1
        weighted = sum(STATE_INDEX[normalize_state(k)] * v for k, v in dwell.items()) / total
        trajectory_dwell = int(max(0, min(100, weighted / 3.0 * 100)))
    else:
        trajectory_dwell = PEAK_SCORE.get(final_state, 25)
    trajectory_component = int(round(0.55 * trajectory_net + 0.45 * trajectory_dwell))

    moment_delta = 0
    observations: list[str] = []
    for raw in moment_events:
        if isinstance(raw, MomentEvent):
            et = raw.event_type
            turn = raw.turn_number
            text = raw.trigger_text
        elif isinstance(raw, Mapping):
            et = str(raw.get("event_type") or "")
            turn = int(raw.get("turn_number") or 0)
            text = str(raw.get("trigger_text") or "")
        else:
            continue
        try:
            et_enum = MomentEventType(et)
        except ValueError:
            continue
        moment_delta += MOMENT_SCORE_DELTA.get(et_enum, 0)
        obs = _observation_for_event(et_enum, turn, text, turn_log)
        if obs:
            observations.append(obs)

    combined = int(
        round(
            max(
                0,
                min(
                    100,
                    0.45 * peak_component
                    + 0.35 * trajectory_component
                    + 0.20 * (50 + moment_delta),
                ),
            )
        )
    )
    # Soft clamp moment influence into the blend above; also expose parts.
    return {
        "emotional_handling": combined,
        "peak_component": peak_component,
        "trajectory_component": trajectory_component,
        "moment_delta": moment_delta,
        "peak_state": peak_state.value,
        "final_state": final_state.value,
        "initial_state": initial_state.value,
        "debrief_observations": observations[:3],
    }


def _observation_for_event(
    et: MomentEventType,
    turn: int,
    trigger_text: str,
    turn_log: Sequence[Mapping[str, Any]],
) -> str:
    snippet = (trigger_text or "").strip()
    if len(snippet) > 120:
        snippet = snippet[:117] + "..."

    if et == MomentEventType.PREMATURE_PUSH:
        return (
            f"You pushed for a next step on turn {turn} while the buyer was still guarded"
            + (f' — "{snippet}"' if snippet else "")
            + ". That typically causes them to shut down."
        )
    if et == MomentEventType.RAPPORT_BUILT:
        return (
            f"Naming a real concern without pitching (turn {turn}) moved the buyer out of Guarded"
            + (f': "{snippet}"' if snippet else ".")
            + " Good instinct."
        )
    if et == MomentEventType.TRUST_SIGNAL:
        return f"The buyer opened up on turn {turn} — trust signal reached OPEN."
    if et == MomentEventType.PEAK_ENGAGEMENT:
        return (
            f"Peak engagement (ENGAGED) on turn {turn}. The buyer started leaning into next steps."
        )
    if et == MomentEventType.TRUST_BROKEN:
        return f"Trust broke around turn {turn}: the buyer dropped two levels from their peak" + (
            f' after "{snippet}"' if snippet else "."
        )
    if et == MomentEventType.RECOVERY:
        return f"Recovery on turn {turn}: after a drop, you rebuilt openness within a few turns."
    if et == MomentEventType.OBJECTION_HANDLED_WELL:
        return (
            f"Objection handled well around turn {turn}"
            + (f' ("{snippet}")' if snippet else "")
            + " — state held or improved."
        )
    if et == MomentEventType.OBJECTION_FUMBLED:
        return (
            f"Objection fumbled around turn {turn}"
            + (f' ("{snippet}")' if snippet else "")
            + " — the buyer cooled off afterward."
        )

    # Fallback: use turn log for a trajectory note
    if turn_log:
        last = turn_log[-1]
        return (
            f"Buyer state moved {last.get('from')} → {last.get('to')} on turn {last.get('turn')} "
            f"({last.get('reason') or 'conversational exchange'})."
        )
    return ""


def classify_scenario_type(
    *,
    call_direction: str = "outbound",
    title: str = "",
    tags: Any = None,
    description: str = "",
    situation_kind: str = "",
    situation_title: str = "",
    explicit: str = "",
) -> str:
    """
    First-class scenario_type: cold_call | follow_up | demo | inbound.

    Prefer an explicit value when present; otherwise classify from call direction,
    tags, and scenario content (not title keywords alone).
    """
    ex = str(explicit or "").strip().lower().replace("-", "_").replace(" ", "_")
    if ex in ("cold", "cold_call"):
        return "cold_call"
    if ex in ("follow_up", "followup"):
        return "follow_up"
    if ex in ("demo", "demo_follow_up", "demofollowup"):
        return "demo"
    if ex == "inbound":
        return "inbound"
    if ex:
        return ex

    direction = str(call_direction or "").strip().lower()
    if direction == "inbound":
        return "inbound"

    tag_list = tags if isinstance(tags, (list, tuple, set)) else []
    tags_l = {str(t).strip().lower().replace("-", "_") for t in tag_list if str(t).strip()}
    blob = " ".join(
        [
            str(title or ""),
            str(description or ""),
            str(situation_kind or ""),
            str(situation_title or ""),
            " ".join(sorted(tags_l)),
        ]
    ).lower()

    if "inbound" in tags_l or "inbound" in blob:
        return "inbound"
    if tags_l & {"demo", "demo_follow_up"} or re.search(r"\bdemo\b", blob):
        return "demo"
    if tags_l & {"follow_up", "followup", "callback"} or re.search(
        r"\bfollow[\s_-]?up\b|\bcallback\b", blob
    ):
        return "follow_up"
    if tags_l & {"cold", "cold_call"} or re.search(r"\bcold\b", blob):
        return "cold_call"
    # Discovery / outbound motion defaults to cold call.
    if "discovery" in tags_l:
        return "cold_call"
    return "cold_call"


def infer_scenario_type_from_meta(meta: Mapping[str, Any]) -> Optional[str]:
    """Resolve scenario_type from metadata; prefers stored first-class field."""
    brief = meta.get("brief") if isinstance(meta.get("brief"), Mapping) else {}
    explicit = str(
        meta.get("scenario_type") or (brief.get("scenario_type") if brief else "") or ""
    ).strip()
    return classify_scenario_type(
        call_direction=str(meta.get("call_direction") or "outbound"),
        title=str(meta.get("scenario_title") or meta.get("title") or ""),
        tags=meta.get("scenario_tags")
        or meta.get("tags")
        or (brief.get("tags") if brief else None),
        description=str(
            meta.get("scenario_description")
            or meta.get("situation_brief")
            or meta.get("description")
            or ""
        ),
        situation_kind=str((brief or {}).get("situation_kind") or ""),
        situation_title=str((brief or {}).get("situation_title") or ""),
        explicit=explicit,
    )
