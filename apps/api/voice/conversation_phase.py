"""Call-phase tuning: later in the call, less interruptive, more patient."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class Phase(str, Enum):
    OPENING = "opening"
    EARLY = "early"
    MID = "mid"
    DEEP = "deep"


@dataclass(frozen=True)
class PhaseConfig:
    min_wait_after_rep_ms: int
    max_consecutive_interruptions: int
    barge_in_extra_threshold: float  # added to Silero prob threshold during bot speech


PHASE_CONFIGS: dict[Phase, PhaseConfig] = {
    Phase.OPENING: PhaseConfig(
        min_wait_after_rep_ms=600,
        max_consecutive_interruptions=2,
        barge_in_extra_threshold=0.14,
    ),
    Phase.EARLY: PhaseConfig(
        min_wait_after_rep_ms=800,
        max_consecutive_interruptions=1,
        barge_in_extra_threshold=0.18,
    ),
    Phase.MID: PhaseConfig(
        min_wait_after_rep_ms=1000,
        max_consecutive_interruptions=1,
        barge_in_extra_threshold=0.22,
    ),
    Phase.DEEP: PhaseConfig(
        min_wait_after_rep_ms=1200,
        max_consecutive_interruptions=0,
        barge_in_extra_threshold=0.26,
    ),
}


def get_phase(elapsed_seconds: float) -> Phase:
    if elapsed_seconds < 45:
        return Phase.OPENING
    if elapsed_seconds < 120:
        return Phase.EARLY
    if elapsed_seconds < 240:
        return Phase.MID
    return Phase.DEEP


def get_phase_config(elapsed_seconds: float) -> PhaseConfig:
    return PHASE_CONFIGS[get_phase(elapsed_seconds)]
