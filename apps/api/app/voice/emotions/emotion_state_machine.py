"""
Dynamic emotion transitions during a voice call.

FrustrationEngine remains authoritative for disengagement; this layer adds rich
customer affect, TTS hints, and optional life-event injections.
"""

from __future__ import annotations

import random
import re
from typing import Any, List, Optional

import structlog

from app.voice.config import voice_settings
from app.voice.emotions.emotion_registry import EMOTION_REGISTRY, EmotionProfile

log = structlog.get_logger(__name__)

_LIFE_EVENTS = [
    "Sorry—my other line is ringing; I'm still here.",
    "My manager just walked by—give me one second.",
    "I just got an email I may need to deal with—keep going.",
    "Hold on, someone tapped me on the shoulder.",
    "Apologies, notification blew up—I'm listening.",
]

_AGGRESSIVE_HINT = re.compile(
    r"\b(stupid|idiot|useless|worst|scam|lawsuit|waste of time|never call again)\b", re.I
)
_EMPATHY_HINT = re.compile(
    r"\b(understand|sorry|hear you|makes sense|fair point|appreciate|thank you for sharing)\b", re.I
)


class EmotionStateMachine:
    """
    Manages dynamic emotion transitions during a call.
    """

    def __init__(
        self,
        initial_emotion_id: str,
        persona_intensity_multiplier: float = 1.0,
        *,
        frustration_engine: Optional[Any] = None,
    ) -> None:
        self._mult = max(0.4, min(1.6, float(persona_intensity_multiplier)))
        self._frustration = frustration_engine
        self._current = (
            EMOTION_REGISTRY.get(initial_emotion_id) or EMOTION_REGISTRY["cautiously_optimistic"]
        )
        self._timeline: List[dict[str, Any]] = [
            {
                "emotion_id": self._current.id,
                "label": self._current.label,
                "category": self._current.category,
                "intensity": round(self._current.intensity * self._mult, 3),
            }
        ]
        self._rng = random.Random()
        self._last_life_event: Optional[str] = None
        self._pending_llm: str = ""
        self._utterances_since_transition: int = 0

    @property
    def current_emotion_id(self) -> str:
        return self._current.id

    @property
    def current_profile(self) -> EmotionProfile:
        return self._current

    @property
    def display_intensity(self) -> float:
        return round(self._current.intensity * self._mult, 3)

    def get_timeline(self) -> List[dict[str, Any]]:
        return list(self._timeline)

    def process_rep_utterance(
        self,
        transcript: str,
        sentiment_score: float,
        *,
        persona_name_used: bool = False,
        elapsed_seconds: float = 0.0,
    ) -> EmotionProfile:
        """
        Optionally transition based on rep language + sentiment.
        Delegates to FrustrationEngine.process_user_turn when attached (single source of truth).
        """
        self._utterances_since_transition += 1
        t = transcript.strip()
        fr_inj = ""
        if self._frustration is not None:
            _, fr_inj = self._frustration.process_user_turn(
                t,
                persona_name_used=persona_name_used,
                call_elapsed_sec=elapsed_seconds,
            )

        prev_id = self._current.id
        moved = False
        drift = min(1.0, max(0.12, 1.05 - elapsed_seconds / 360.0))
        if _AGGRESSIVE_HINT.search(t) or sentiment_score < -0.35:
            tgt = self._pick_from_category("NEGATIVE_AGGRESSIVE") or self._current
            if tgt.id != self._current.id:
                self._transition_to(tgt, reason="rep_aggressive_language")
                moved = True
        elif _EMPATHY_HINT.search(t) and sentiment_score > 0.25:
            tgt = self._pick_from_category("POSITIVE") or self._current
            if tgt.id != self._current.id and self._rng.random() < 0.45:
                self._transition_to(tgt, reason="rep_empathy")
                moved = True
        elif sentiment_score < -0.15 and self._rng.random() < 0.35 * drift:
            min_u = int(getattr(voice_settings, "EMOTION_MIN_TURNS_BETWEEN_RANDOM_DRIFT", 4) or 4)
            if not (
                getattr(voice_settings, "EMOTION_STATE_MACHINE_V2", True)
                and self._utterances_since_transition < min_u
            ):
                nxt_id = max(
                    self._current.transition_probabilities.items(),
                    key=lambda kv: kv[1],
                )[0]
                nxt = EMOTION_REGISTRY.get(nxt_id)
                if nxt and nxt.id != self._current.id:
                    self._transition_to(nxt, reason="markov_soft")
                    moved = True

        if not moved and self._rng.random() < 0.08 * drift:
            min_u = int(getattr(voice_settings, "EMOTION_MIN_TURNS_BETWEEN_RANDOM_DRIFT", 4) or 4)
            if not (
                getattr(voice_settings, "EMOTION_STATE_MACHINE_V2", True)
                and self._utterances_since_transition < min_u
            ):
                nxt_id = self._rng.choice(list(self._current.transition_probabilities.keys()))
                nxt = EMOTION_REGISTRY.get(nxt_id)
                if nxt and nxt.id != self._current.id:
                    self._transition_to(nxt, reason="ambient_shift")

        life = self.get_random_life_event_trigger()
        life_txt = ""
        if life:
            life_txt = f"\n\nBrief real-world moment you may mention once, naturally: {life}"
        parts = [
            p
            for p in (fr_inj.strip(), self._current.llm_behavior_instructions + life_txt)
            if p.strip()
        ]
        self._pending_llm = "\n\n".join(parts)

        return self._current

    def _pick_from_category(self, category: str) -> Optional[EmotionProfile]:
        pool = [p for p in EMOTION_REGISTRY.values() if p.category == category]
        if not pool:
            return None
        return self._rng.choice(pool)

    def _transition_to(self, profile: EmotionProfile, *, reason: str) -> None:
        self._current = profile
        self._utterances_since_transition = 0
        self._timeline.append(
            {
                "emotion_id": profile.id,
                "label": profile.label,
                "category": profile.category,
                "intensity": round(profile.intensity * self._mult, 3),
                "reason": reason,
            }
        )
        log.info(
            "emotion.transition",
            emotion_id=profile.id,
            category=profile.category,
            reason=reason,
        )

    def get_random_life_event_trigger(self) -> Optional[str]:
        if self._rng.random() > 0.05:
            return None
        return self._rng.choice(_LIFE_EVENTS)

    def get_current_llm_injection(self) -> str:
        return self._pending_llm.strip() or self._current.llm_behavior_instructions

    def get_tts_overrides(self) -> dict:
        p = self._current
        return {
            "speech_rate_mult": float(p.tts_style_hints.get("speech_rate_mult", 1.0)),
            "pitch_hint": str(p.tts_style_hints.get("pitch_hint", "+0%")),
            "response_latency_ms_range": p.response_latency_ms_range,
            "interruption_tendency": min(1.0, p.interruption_tendency * self._mult),
            "silence_tolerance_seconds": p.silence_tolerance_seconds,
        }
