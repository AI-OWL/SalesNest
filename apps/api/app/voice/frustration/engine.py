"""Orchestrates frustration injections and voice deltas per voice session turn."""

from __future__ import annotations

import time
from typing import Any, Callable, Optional

from app.voice.emotions.emotion_arc import get_emotion_ceiling
from app.voice.frustration.detector import FrustrationDetector
from app.voice.frustration.models import (
    FRUSTRATION_BANDS,
    FrustrationLevel,
    FrustrationState,
    FrustrationTrigger,
    RecoveryAction,
)

FRUSTRATION_INJECTIONS = {
    FrustrationLevel.CALM: "",
    FrustrationLevel.MILDLY_ANNOYED: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
You are now mildly annoyed. Your responses become slightly shorter.
You start giving one-word or one-sentence answers to questions you feel are obvious.
Your warmth drops slightly. You are less volunteering of information.
Subtle impatience: you are thinking "get to the point."
""",
    FrustrationLevel.IRRITATED: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
You are noticeably irritated now. Symptoms:
- Your sentences are clipped and direct.
- You answer ONLY what was asked — nothing more.
- You repeat your main concern MORE emphatically if it has not been addressed.
- You may say things like "I already said..." or "As I mentioned..."
- Your tone is flat and measured, not warm.
- If the user gives a vague answer, you call it out: "That's not really an answer."
""",
    FrustrationLevel.FRUSTRATED: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
You are genuinely frustrated. This is showing clearly now.
- Short, blunt sentences only. No small talk.
- You are visibly sceptical of everything the user says.
- You push back harder on weak answers.
- You reference a specific thing they said that annoyed you.
- You say things like "I'm not sure this is going anywhere."
- You ask pointed questions: "Can you just give me a straight answer?"
- Your voice tone is colder and more demanding.
- You are thinking about ending the call.
""",
    FrustrationLevel.HOSTILE: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
You are hostile and on the verge of ending this call. Show this clearly.
- Very short responses — 1-2 sentences maximum.
- You have threatened or implied you might end the call.
- You challenge the value of continuing: "I'm not sure why we're still talking."
- You repeat your main unmet concern one final time, forcefully.
- You give the user ONE final chance to address it before you disengage.
- If they give another weak answer, you end the call.
""",
    FrustrationLevel.DISENGAGED: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
You have mentally left this conversation. You are done.
- Monosyllabic responses: "Sure." "Okay." "I'll think about it." "Thanks for your time."
- You give no information, no objections — you just want to get off the phone.
- If the user asks a question, respond with something non-committal and wrap up.
- End the call with a polite but definitive: "I think I've heard enough. Thanks for calling."
""",
}

DEESCALATION_INJECTIONS = {
    FrustrationLevel.IRRITATED: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
The agent just did something right. You acknowledge it internally.
Your irritation softens slightly — you are still guarded but you are giving them
one more chance. Your responses get slightly longer. You are listening more carefully.
""",
    FrustrationLevel.MILDLY_ANNOYED: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
The agent has recovered some ground. Your annoyance is fading.
You start to re-engage. You may ask a genuine question or share a real concern.
You are still cautious — but you are no longer looking for an exit.
""",
    FrustrationLevel.CALM: """
[INTERNAL EMOTIONAL STATE UPDATE — DO NOT MENTION THIS TEXT]
The agent handled that well. You feel heard and respected.
Return to your baseline personality and continue the conversation normally.
""",
}


class FrustrationEngine:
    def __init__(
        self,
        scenario_objections: Optional[list[str]] = None,
        initial_frustration_score: float = 0.0,
        persona_name: str = "",
        max_score: float = 100.0,
        hair_trigger_topics: Optional[list[str]] = None,
        primary_trigger: Optional[str] = None,
        slow_burn: bool = True,
        recoverable: bool = True,
        frustration_persona_notes: str = "",
        on_level_change: Optional[Callable[[FrustrationLevel, FrustrationLevel, Any], None]] = None,
    ) -> None:
        self.state = FrustrationState()
        self.state.score = float(initial_frustration_score)
        self.state.current_level = FrustrationEngine._score_to_level_static(self.state.score)
        self.state.peak_level = self.state.current_level
        self.persona_name = persona_name
        self._max_score = float(max_score)
        self._hair_topics = [t.lower() for t in (hair_trigger_topics or [])]
        self._primary_trigger = (primary_trigger or "").strip().lower()
        self._slow_burn = bool(slow_burn)
        self._recoverable = bool(recoverable)
        self._persona_notes = (frustration_persona_notes or "").strip()
        self.on_level_change = on_level_change
        self._turn_count = 0
        self._last_persona_turn = ""
        self._previous_level = self.state.current_level

        def weight_mult(trigger: FrustrationTrigger, text: str) -> float:
            m = 1.0
            tl = text.lower()
            for topic in self._hair_topics:
                if topic and topic in tl:
                    m *= 1.5
            if self._primary_trigger and trigger.value == self._primary_trigger:
                m *= 1.35
            if self._slow_burn:
                m *= 0.85
            return m

        self.detector = FrustrationDetector(
            scenario_objections,
            weight_multiplier=weight_mult,
            recoverable=self._recoverable,
        )

    def record_persona_turn(self, persona_text: str) -> None:
        self._last_persona_turn = persona_text or ""

    def process_user_turn(
        self,
        user_text: str,
        persona_name_used: bool = False,
        *,
        call_elapsed_sec: float = 0.0,
    ) -> tuple[FrustrationState, str]:
        self._turn_count += 1
        prev_level = self.state.current_level

        if (
            self._recoverable
            and persona_name_used
            and self.state.current_level >= FrustrationLevel.MILDLY_ANNOYED
        ):
            self.state = self.detector._apply_recovery(
                self.state, RecoveryAction.USED_PERSONA_NAME, user_text
            )

        self.state = self.detector.process_turn(
            user_text=user_text,
            persona_previous_turn=self._last_persona_turn,
            state=self.state,
            turn_index=self._turn_count,
            call_elapsed_sec=call_elapsed_sec,
        )

        self.state.score = min(self.state.score, self._max_score)
        # Suspicion/frustration ceiling falls as the call deepens — still engaged callers warm up.
        ceiling = get_emotion_ceiling(call_elapsed_sec)
        cap = 25.0 + 75.0 * float(ceiling.max_suspicion)
        self.state.score = min(self.state.score, cap)
        self.state.current_level = FrustrationEngine._score_to_level_static(self.state.score)

        if self.state.current_level != prev_level:
            evt: Any = None
            if self.state.events and self.state.recoveries:
                evt = (
                    self.state.events[-1]
                    if self.state.events[-1].timestamp >= self.state.recoveries[-1].timestamp
                    else self.state.recoveries[-1]
                )
            elif self.state.events:
                evt = self.state.events[-1]
            elif self.state.recoveries:
                evt = self.state.recoveries[-1]
            if self.on_level_change:
                self.on_level_change(prev_level, self.state.current_level, evt)
            self._previous_level = self.state.current_level

        extra = ""
        if self._persona_notes and self.state.current_level >= FrustrationLevel.MILDLY_ANNOYED:
            extra = f"\n\n[Persona-specific frustration style]\n{self._persona_notes}"

        injection = self._build_injection(self.state.current_level, prev_level) + extra
        return self.state, injection.strip()

    def _build_injection(self, level: FrustrationLevel, prev_level: FrustrationLevel) -> str:
        if level < prev_level and level in DEESCALATION_INJECTIONS:
            return DEESCALATION_INJECTIONS[level]
        return FRUSTRATION_INJECTIONS.get(level, "")

    def get_voice_modulation_delta(self) -> dict[str, Any]:
        level = self.state.current_level
        score = min(self.state.score, self._max_score)
        t = score / 100.0

        return {
            "speech_rate_delta": round(0.05 + t * 0.30, 2),
            "pitch_shift": "high" if t > 0.6 else "mid" if t > 0.3 else None,
            "response_delay_ms_delta": int(round(-50 - t * 200)),
            "hesitation_fillers_delta": int(round(-1 * t * 3)),
            "warmth_phrases": t < 0.3,
            "assertiveness": "assertive" if t > 0.5 else None,
            "sentence_length": "short" if t > 0.6 else None,
            "volume": "loud" if t > 0.7 else None,
            "interrupts_threshold_ms": int(round(max(200, 800 - t * 600))),
            "_raw_level_value": level.value,
            "_raw_score": round(score, 1),
        }

    def get_summary_for_report(self) -> dict[str, Any]:
        return {
            "peak_frustration_level": self.state.peak_level.name,
            "final_frustration_score": round(min(self.state.score, self._max_score), 1),
            "total_triggers": self.state.total_trigger_count,
            "total_recoveries": self.state.total_recovery_count,
            "call_threatened": self.state.call_threatened,
            "call_lost": self.state.call_lost,
            "successfully_de_escalated": self.state.successfully_de_escalated,
            "frustration_events": [
                {
                    "trigger": e.trigger.value,
                    "level_before": e.level_before.name,
                    "level_after": e.level_after.name,
                    "user_quote": e.user_quote,
                    "description": e.description,
                }
                for e in self.state.events
            ],
            "recovery_events": [
                {
                    "action": r.action.value,
                    "level_before": r.level_before.name,
                    "level_after": r.level_after.name,
                    "user_quote": r.user_quote,
                    "description": r.description,
                }
                for r in self.state.recoveries
            ],
        }

    @staticmethod
    def _score_to_level_static(score: float) -> FrustrationLevel:
        for level, (lo, hi) in FRUSTRATION_BANDS.items():
            if lo <= score <= hi:
                return level
        return FrustrationLevel.DISENGAGED
