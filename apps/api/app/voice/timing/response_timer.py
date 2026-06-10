"""Human-like response delays before LLM/TTS."""

from __future__ import annotations

import asyncio
import random
from dataclasses import dataclass
from typing import TYPE_CHECKING, Dict, Optional

from app.voice.emotions.emotion_registry import EMOTION_REGISTRY

if TYPE_CHECKING:
    pass


@dataclass
class TimingProfile:
    base_latency_ms: int
    thinking_sound_probability: float
    thinking_sound_duration_ms: int
    variable_jitter_ms: int


def _profile_from_emotion(emotion_id: str) -> TimingProfile:
    p = EMOTION_REGISTRY.get(emotion_id) or EMOTION_REGISTRY["cautiously_optimistic"]
    lo, hi = p.response_latency_ms_range
    base = int((lo + hi) / 2)
    jitter = max(80, int((hi - lo) / 2))
    think_p = 0.45 if hi - lo > 900 else 0.22
    think_ms = max(350, min(1200, int(jitter * 1.1)))
    return TimingProfile(
        base_latency_ms=base,
        thinking_sound_probability=think_p,
        thinking_sound_duration_ms=think_ms,
        variable_jitter_ms=jitter,
    )


class ResponseTimer:
    """
    Computes pre-LLM delay from emotion + utterance shape.
    """

    EMOTION_TIMING_MAP: Dict[str, TimingProfile] = {}
    DEFAULT = TimingProfile(900, 0.2, 700, 350)

    def __init__(self) -> None:
        self._rng = random.Random()
        if not ResponseTimer.EMOTION_TIMING_MAP:
            for eid in EMOTION_REGISTRY:
                ResponseTimer.EMOTION_TIMING_MAP[eid] = _profile_from_emotion(eid)

    def profile_for(self, emotion_id: str) -> TimingProfile:
        return self.EMOTION_TIMING_MAP.get(emotion_id) or self.DEFAULT

    def compute_delay(
        self,
        emotion_id: str,
        rep_utterance_word_count: int,
        rep_asked_question: bool,
        rep_utterance_sentiment: float,
    ) -> int:
        prof = self.profile_for(emotion_id)
        delay = prof.base_latency_ms
        delay += int(max(0, rep_utterance_word_count - 12) * 28)
        if rep_asked_question:
            delay += int(120 + 40 * max(0, rep_utterance_word_count // 20))
        if rep_utterance_sentiment < -0.25:
            delay = int(delay * 0.72)
        elif rep_utterance_sentiment > 0.35:
            delay = int(delay * 1.08)
        jitter = self._rng.randint(-prof.variable_jitter_ms, prof.variable_jitter_ms)
        delay = max(0, delay + jitter)
        return int(delay)

    async def apply_delay_with_thinking_sound(
        self,
        delay_ms: int,
        profile: TimingProfile,
        ws,
    ) -> None:
        if delay_ms <= 0:
            return
        if self._rng.random() < profile.thinking_sound_probability and delay_ms > 350:
            try:
                await ws.send_json(
                    {
                        "type": "thinking_sound",
                        "hint": self._rng.choice(["hmm", "uh", "let me think"]),
                    }
                )
            except Exception:
                pass
            mid = min(profile.thinking_sound_duration_ms, max(0, delay_ms - 120))
            await asyncio.sleep(mid / 1000.0)
            await asyncio.sleep(max(0.0, (delay_ms - mid) / 1000.0))
        else:
            await asyncio.sleep(delay_ms / 1000.0)
