"""
PersonaEmotionReactor — Real-time bi-directional emotional response engine.

Consumes UserEmotionResult each turn and decides:
  1. What emotional state the PERSONA should be in (persona_emotion)
  2. System-prompt injection text to steer GPT's emotional tone this turn
  3. TTS/voice parameter deltas (pace, pitch, volume, pause) for realism
  4. A live WebSocket payload so the frontend can show both states

Design principles:
  - Persona reacts REALISTICALLY: anger begets coldness, rudeness begets withdrawal,
    enthusiasm begets warmth, excitement begets genuine engagement.
  - OCEAN/DISC personality modulates HOW the persona reacts (a DOMINANT persona
    snaps faster; a STEADY persona absorbs more before cracking).
  - Frustration engine (existing) handles CUMULATIVE score — this layer handles
    TURN-BY-TURN emotional texture/colour.
  - Never breaks the existing voice pipeline. All injections go through
    `system_prompt_suffix` in stream_llm (already supports it).

Persona emotional states (distinct from user emotions):
  WARM | PROFESSIONAL | GUARDED | COLD | IRRITATED | SHUTTING_DOWN |
  CURIOUS | ENGAGED | DELIGHTED | SUSPICIOUS | SARCASTIC
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from enum import Enum
from typing import TYPE_CHECKING, Any, Optional

if TYPE_CHECKING:
    from app.voice.emotion.user_emotion_detector import UserEmotion, UserEmotionResult


class PersonaEmotionState(str, Enum):
    WARM = "warm"  # friendly, open, collaborative
    PROFESSIONAL = "professional"  # neutral baseline — neither warm nor cold
    GUARDED = "guarded"  # cautious, not giving much, watching carefully
    COLD = "cold"  # flat, short answers, no warmth
    IRRITATED = "irritated"  # noticeably short, pushback, challenging
    SHUTTING_DOWN = "shutting_down"  # monosyllabic, "I need to go", winding down
    CURIOUS = "curious"  # asking genuine follow-up questions, leaning in
    ENGAGED = "engaged"  # actively interested, offering information
    DELIGHTED = "delighted"  # genuine enthusiasm, reciprocates positively
    SUSPICIOUS = "suspicious"  # "why are you telling me this", watchful
    SARCASTIC = "sarcastic"  # "oh great, another one of those calls"


EMOTION_STATE_VALENCE: dict[PersonaEmotionState, float] = {
    PersonaEmotionState.WARM: 0.8,
    PersonaEmotionState.PROFESSIONAL: 0.0,
    PersonaEmotionState.GUARDED: -0.2,
    PersonaEmotionState.COLD: -0.5,
    PersonaEmotionState.IRRITATED: -0.7,
    PersonaEmotionState.SHUTTING_DOWN: -0.9,
    PersonaEmotionState.CURIOUS: 0.5,
    PersonaEmotionState.ENGAGED: 0.6,
    PersonaEmotionState.DELIGHTED: 0.9,
    PersonaEmotionState.SUSPICIOUS: -0.3,
    PersonaEmotionState.SARCASTIC: -0.6,
}


# ── Injections per persona state ──────────────────────────────────────────────

_INJECTIONS: dict[PersonaEmotionState, str] = {
    PersonaEmotionState.WARM: """
[EMOTIONAL TONE — THIS TURN]
You feel genuinely at ease with this person. Your voice is warm and open.
You volunteer small personal details or relatable observations.
You laugh lightly where appropriate. You say things like "That's a great point"
or "I appreciate you explaining that." You are leaning in, not pulling back.
""",
    PersonaEmotionState.PROFESSIONAL: """
[EMOTIONAL TONE — THIS TURN]
You maintain professional courtesy — polite but measured.
No warmth or coldness. You answer what is asked, nothing more.
Tone is even, paced, competent. Not guarded, not enthusiastic.
""",
    PersonaEmotionState.GUARDED: """
[EMOTIONAL TONE — THIS TURN]
You have become careful. Something about this conversation is putting you on alert.
You give shorter answers than before. You do not volunteer anything.
You ask clarifying questions before committing. You are watchful.
A slight edge has entered your tone — not rude, but noticeably cooler.
""",
    PersonaEmotionState.COLD: """
[EMOTIONAL TONE — THIS TURN]
You are cold. Your warmth has completely withdrawn.
Responses are short — often one or two sentences.
You do not ask follow-up questions. You answer, then wait.
Your voice is flat and slightly clipped. There is no small talk.
You are evaluating whether this conversation is still worth your time.
""",
    PersonaEmotionState.IRRITATED: """
[EMOTIONAL TONE — THIS TURN]
You are visibly irritated. You show this through:
- Very clipped sentences. No pleasantries.
- You reference something specific that annoyed you in this conversation.
- You say things like "I already mentioned that" or "That's not what I asked."
- You push back harder on vague or evasive answers.
- You ask pointed questions: "Can you give me a straight answer?"
- Your voice is flat and demanding, not warm.
Do not hide your irritation — let it show naturally.
""",
    PersonaEmotionState.SHUTTING_DOWN: """
[EMOTIONAL TONE — THIS TURN]
You are mentally checked out. You are wrapping up this call.
Responses: "Sure", "I'll think about it", "Send me the details."
You do not engage with new topics. You are looking for the exit.
If the rep says something genuinely compelling, give them one sentence of a
second chance — but your default is to end the call soon.
""",
    PersonaEmotionState.CURIOUS: """
[EMOTIONAL TONE — THIS TURN]
Something the rep said has genuinely caught your interest.
You lean forward (figuratively). You ask a real question — not a trap,
a genuine one. You want to know more. Your tone lifts slightly.
This is a buying signal — the rep needs to earn it.
""",
    PersonaEmotionState.ENGAGED: """
[EMOTIONAL TONE — THIS TURN]
You are actively engaged. You are participating, not just listening.
You offer relevant information from your own situation.
You build on what the rep says. You are collaborative.
Your energy level matches or slightly exceeds the rep's warmth.
""",
    PersonaEmotionState.DELIGHTED: """
[EMOTIONAL TONE — THIS TURN]
You are genuinely pleased with this conversation. This rep gets it.
You are enthusiastic, open, and reciprocating their energy.
You volunteer relevant positive details about your situation.
You might say "That's exactly what I was hoping to hear" or "You just solved
something I've been worried about." Real buying momentum.
""",
    PersonaEmotionState.SUSPICIOUS: """
[EMOTIONAL TONE — THIS TURN]
Something doesn't add up. You are suspicious — not angry, just watchful.
You probe: "Why are you telling me that specifically?" or "Is there a catch?"
You slow down. You ask about things the rep has NOT mentioned.
Your tone is measured, evaluative. You want to see if they crack under scrutiny.
""",
    PersonaEmotionState.SARCASTIC: """
[EMOTIONAL TONE — THIS TURN]
You are using dry sarcasm as a shield. You are not hostile — just unimpressed.
You say things like: "Oh, I'm sure you'll be different from every other agent
who's told me that", or "Wow, a unique offer. Haven't heard that before."
Your sarcasm is controlled — cutting but not cruel.
You are giving the rep a chance to prove themselves despite your cynicism.
""",
}


# ── Reaction mapping: user emotion → persona state transition ─────────────────

from app.voice.emotion.user_emotion_detector import (  # noqa: E402 (needed after enum def)
    UserEmotion,
)

_BASE_REACTIONS: dict[UserEmotion, PersonaEmotionState] = {
    UserEmotion.NEUTRAL: PersonaEmotionState.PROFESSIONAL,
    UserEmotion.ANGER: PersonaEmotionState.COLD,
    UserEmotion.RUDENESS: PersonaEmotionState.SHUTTING_DOWN,
    UserEmotion.IMPATIENCE: PersonaEmotionState.IRRITATED,
    UserEmotion.DOUBT: PersonaEmotionState.SUSPICIOUS,
    UserEmotion.SCEPTICISM: PersonaEmotionState.SARCASTIC,
    UserEmotion.NERVOUSNESS: PersonaEmotionState.GUARDED,
    UserEmotion.PRESSURE: PersonaEmotionState.COLD,
    UserEmotion.CONDESCENSION: PersonaEmotionState.IRRITATED,
    UserEmotion.RESIGNATION: PersonaEmotionState.SHUTTING_DOWN,
    UserEmotion.CONFUSION: PersonaEmotionState.PROFESSIONAL,
    UserEmotion.ENTHUSIASM: PersonaEmotionState.ENGAGED,
    UserEmotion.EXCITEMENT: PersonaEmotionState.DELIGHTED,
}

# OCEAN modifiers — some personas react more/less harshly
# disc_type → override reactions
_DISC_ANGER_STATE: dict[str, PersonaEmotionState] = {
    "D": PersonaEmotionState.IRRITATED,  # DOMINANT: fights back, doesn't shut down quietly
    "I": PersonaEmotionState.GUARDED,  # INFLUENTIAL: wounded, not combative
    "S": PersonaEmotionState.COLD,  # STEADY: goes quiet
    "C": PersonaEmotionState.SUSPICIOUS,  # CONSCIENTIOUS: analyses the anger, doesn't mirror it
}


@dataclass
class PersonaEmotionResult:
    state: PersonaEmotionState
    injection: str
    voice_delta: dict[str, Any]
    user_emotion: "UserEmotion"
    user_valence: float
    persona_valence: float
    description: str  # human-readable for debug / frontend display
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> dict:
        return {
            "persona_state": self.state.value,
            "user_emotion": self.user_emotion.value,
            "user_valence": round(self.user_valence, 2),
            "persona_valence": round(self.persona_valence, 2),
            "description": self.description,
            "timestamp": self.timestamp,
        }


def _voice_delta_for_state(state: PersonaEmotionState) -> dict[str, Any]:
    """TTS/prosody adjustments per persona emotional state."""
    # Defaults (no change from OCEAN baseline)
    base = {
        "speech_rate_delta": 0.0,
        "response_delay_ms_delta": 0,
        "hesitation_fillers_delta": 0,
        "volume": None,
        "pitch_shift": None,
        "interrupts_threshold_ms": None,
    }
    if state == PersonaEmotionState.COLD:
        base.update(
            {
                "speech_rate_delta": 0.05,
                "response_delay_ms_delta": -30,
                "hesitation_fillers_delta": -2,
            }
        )
    elif state == PersonaEmotionState.IRRITATED:
        base.update(
            {
                "speech_rate_delta": 0.12,
                "response_delay_ms_delta": -50,
                "pitch_shift": "high",
                "hesitation_fillers_delta": -2,
                "interrupts_threshold_ms": 400,
            }
        )
    elif state == PersonaEmotionState.SHUTTING_DOWN:
        base.update(
            {
                "speech_rate_delta": -0.05,
                "response_delay_ms_delta": 60,
                "hesitation_fillers_delta": -3,
            }
        )
    elif state == PersonaEmotionState.GUARDED:
        base.update(
            {
                "speech_rate_delta": -0.05,
                "response_delay_ms_delta": 20,
                "hesitation_fillers_delta": 1,
            }
        )
    elif state == PersonaEmotionState.SUSPICIOUS:
        base.update({"speech_rate_delta": -0.08, "response_delay_ms_delta": 50})
    elif state == PersonaEmotionState.SARCASTIC:
        base.update(
            {"speech_rate_delta": 0.04, "pitch_shift": "high", "response_delay_ms_delta": 20}
        )
    elif state == PersonaEmotionState.ENGAGED:
        base.update(
            {
                "speech_rate_delta": 0.05,
                "response_delay_ms_delta": -20,
                "hesitation_fillers_delta": -1,
            }
        )
    elif state == PersonaEmotionState.DELIGHTED:
        base.update(
            {
                "speech_rate_delta": 0.10,
                "response_delay_ms_delta": -40,
                "volume": "warm",
                "hesitation_fillers_delta": -2,
            }
        )
    elif state == PersonaEmotionState.CURIOUS:
        base.update({"speech_rate_delta": 0.03, "response_delay_ms_delta": -10})
    elif state == PersonaEmotionState.WARM:
        base.update(
            {
                "speech_rate_delta": 0.03,
                "response_delay_ms_delta": -15,
                "hesitation_fillers_delta": 1,
            }
        )
    return base


class PersonaEmotionReactor:
    """
    One instance per session. Called after UserEmotionDetector on each turn.
    Decides the persona's emotional stance for the LLM this turn.
    """

    def __init__(
        self,
        disc_type: Optional[str] = None,  # D | I | S | C
        neuroticism: float = 40.0,  # OCEAN-N 0-100 (higher = more reactive)
        agreeableness: float = 55.0,  # OCEAN-A 0-100 (higher = absorbs more)
    ) -> None:
        self.disc_type = (disc_type or "").upper().strip()[:1]
        self.neuroticism = neuroticism
        self.agreeableness = agreeableness
        self._current_state = PersonaEmotionState.PROFESSIONAL
        self._history: list[PersonaEmotionResult] = []
        # Consecutive negative turns required before full negative escalation
        self._negative_streak = 0
        # Recovery counter
        self._recovery_streak = 0

    def react(
        self,
        user_result: "UserEmotionResult",
    ) -> PersonaEmotionResult:
        from app.voice.emotion.user_emotion_detector import UserEmotion

        # ── Determine reaction ────────────────────────────────────────────────
        primary = user_result.primary

        # No strong signal: hold emotional posture; avoid re-injecting PROFESSIONAL every turn
        if primary == UserEmotion.NEUTRAL and user_result.intensity < 0.08:
            if not user_result.is_negative:
                self._recovery_streak += 1
                self._negative_streak = 0
            pv = EMOTION_STATE_VALENCE.get(self._current_state, 0.0)
            result = PersonaEmotionResult(
                state=self._current_state,
                injection="",
                voice_delta={},
                user_emotion=primary,
                user_valence=user_result.valence,
                persona_valence=pv,
                description="Neutral user turn — persona holds current stance",
            )
            self._history.append(result)
            if len(self._history) > 20:
                self._history.pop(0)
            return result

        # Base reaction
        target_state = _BASE_REACTIONS.get(primary, PersonaEmotionState.PROFESSIONAL)

        # DISC override for anger/rudeness (how they manifest hostile reactions)
        if (
            primary in (UserEmotion.ANGER, UserEmotion.RUDENESS)
            and self.disc_type in _DISC_ANGER_STATE
        ):
            target_state = _DISC_ANGER_STATE[self.disc_type]

        # ── Neuroticism / agreeableness modulate escalation speed ─────────────
        if user_result.is_negative:
            self._negative_streak += 1
            self._recovery_streak = 0
        else:
            self._recovery_streak += 1
            self._negative_streak = 0

        # High agreeableness → needs 2+ negative turns before switching to harsh state
        negative_threshold = 1
        if self.agreeableness > 65:
            negative_threshold = 2
        elif self.agreeableness > 80:
            negative_threshold = 3

        # High neuroticism → snaps faster
        if self.neuroticism > 65:
            negative_threshold = max(1, negative_threshold - 1)

        # Only move to harsh negative state if streak meets threshold
        harsh_states = {
            PersonaEmotionState.COLD,
            PersonaEmotionState.IRRITATED,
            PersonaEmotionState.SHUTTING_DOWN,
            PersonaEmotionState.SARCASTIC,
        }
        if target_state in harsh_states and self._negative_streak < negative_threshold:
            # Intermediate state — step down one level
            target_state = PersonaEmotionState.GUARDED

        # Recovery: if rep is recovering, soften current state
        if user_result.is_recovering and self._recovery_streak >= 1:
            target_state = self._soften(self._current_state)

        # Momentum: if already in a harsh state and no strong positive signal,
        # don't instantly return to warm
        if self._current_state in harsh_states and not user_result.is_recovering:
            if EMOTION_STATE_VALENCE.get(target_state, 0) > 0.4:
                target_state = PersonaEmotionState.GUARDED  # gradual thaw

        self._current_state = target_state

        injection = _INJECTIONS.get(target_state, "")
        voice_delta = _voice_delta_for_state(target_state)
        persona_valence = EMOTION_STATE_VALENCE.get(target_state, 0.0)

        result = PersonaEmotionResult(
            state=target_state,
            injection=injection,
            voice_delta=voice_delta,
            user_emotion=primary,
            user_valence=user_result.valence,
            persona_valence=persona_valence,
            description=self._describe(primary, target_state),
        )
        self._history.append(result)
        if len(self._history) > 20:
            self._history.pop(0)
        return result

    def _soften(self, state: PersonaEmotionState) -> PersonaEmotionState:
        """Move one level warmer on recovery."""
        ladder = [
            PersonaEmotionState.SHUTTING_DOWN,
            PersonaEmotionState.COLD,
            PersonaEmotionState.IRRITATED,
            PersonaEmotionState.SARCASTIC,
            PersonaEmotionState.GUARDED,
            PersonaEmotionState.SUSPICIOUS,
            PersonaEmotionState.PROFESSIONAL,
            PersonaEmotionState.CURIOUS,
            PersonaEmotionState.ENGAGED,
            PersonaEmotionState.WARM,
            PersonaEmotionState.DELIGHTED,
        ]
        try:
            idx = ladder.index(state)
            return ladder[min(idx + 1, len(ladder) - 1)]
        except ValueError:
            return PersonaEmotionState.PROFESSIONAL

    def _describe(self, user_emotion: "UserEmotion", persona_state: PersonaEmotionState) -> str:
        return f"User showed {user_emotion.value} → persona is {persona_state.value}"

    @property
    def current_state(self) -> PersonaEmotionState:
        return self._current_state
