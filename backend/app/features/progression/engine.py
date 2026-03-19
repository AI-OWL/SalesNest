"""
Persona Difficulty Progression Engine

Adjusts persona difficulty level (1-5) in real time based on rep performance.
"""
from __future__ import annotations

import logging
import time
from typing import Dict, Optional

logger = logging.getLogger(__name__)

DIFFICULTY_LEVELS = {
    1: {
        "name": "Receptive",
        "color": "#3B82F6",
        "description": "Warm, agreeable, minimal objections",
        "modifier": "Be agreeable. Only raise 1 minor concern. Show genuine interest.",
    },
    2: {
        "name": "Neutral",
        "color": "#22C55E",
        "description": "Normal resistance, 2-3 objections",
        "modifier": "Be professionally skeptical. Ask for evidence on claims.",
    },
    3: {
        "name": "Skeptical",
        "color": "#F59E0B",
        "description": "Challenges claims, probing questions",
        "modifier": "Be skeptical. Challenge every claim with 'how do you know that?' Push back on price.",
    },
    4: {
        "name": "Resistant",
        "color": "#F97316",
        "description": "Deflects, references competitors",
        "modifier": "Be resistant. Reference a competitor. Express time pressure. Require strong proof.",
    },
    5: {
        "name": "Hostile",
        "color": "#EF4444",
        "description": "Confrontational, interrupts, unrealistic demands",
        "modifier": "Be very direct and challenging. Interrupt with objections. Set a budget 40% below asking.",
    },
}

SCORE_THRESHOLD_UP = 78    # Advance difficulty if rolling avg above this
SCORE_THRESHOLD_DOWN = 45  # Reduce difficulty if rolling avg below this
MIN_SECONDS_BETWEEN_UP = 60    # Maximum one level increase per 60s
MIN_SECONDS_BETWEEN_DOWN = 90  # Maximum one level decrease per 90s


class ProgressionEngine:
    """Per-session difficulty tracker."""

    def __init__(self, initial_level: int = 2):
        self._level = max(1, min(5, initial_level))
        self._score_window: list[float] = []
        self._last_up_ts = 0.0
        self._last_down_ts = 0.0
        self._history: list[dict] = [{"ts": 0, "level": self._level}]

    @property
    def level(self) -> int:
        return self._level

    @property
    def level_info(self) -> dict:
        return DIFFICULTY_LEVELS[self._level]

    @property
    def timeline(self) -> list[dict]:
        return list(self._history)

    def push_score(self, ocean_score: float, elapsed_sec: float) -> Optional[dict]:
        """
        Push a new OCEAN compatibility score (0-100) and check if difficulty should change.

        Returns a dict with new level info if level changed, else None.
        """
        self._score_window.append(ocean_score)
        if len(self._score_window) > 3:
            self._score_window = self._score_window[-3:]

        if len(self._score_window) < 2:
            return None

        rolling_avg = sum(self._score_window) / len(self._score_window)
        now = time.time()

        # Check for level increase
        if (
            rolling_avg > SCORE_THRESHOLD_UP
            and self._level < 5
            and (now - self._last_up_ts) >= MIN_SECONDS_BETWEEN_UP
        ):
            self._level += 1
            self._last_up_ts = now
            self._history.append({"ts": int(elapsed_sec), "level": self._level})
            logger.info(f"Difficulty increased to {self._level} (avg score: {rolling_avg:.1f})")
            return {
                "changed": True,
                "level": self._level,
                "direction": "up",
                **DIFFICULTY_LEVELS[self._level],
            }

        # Check for level decrease
        if (
            rolling_avg < SCORE_THRESHOLD_DOWN
            and self._level > 1
            and (now - self._last_down_ts) >= MIN_SECONDS_BETWEEN_DOWN
        ):
            self._level -= 1
            self._last_down_ts = now
            self._history.append({"ts": int(elapsed_sec), "level": self._level})
            logger.info(f"Difficulty decreased to {self._level} (avg score: {rolling_avg:.1f})")
            return {
                "changed": True,
                "level": self._level,
                "direction": "down",
                **DIFFICULTY_LEVELS[self._level],
            }

        return None

    def get_llm_modifier(self) -> str:
        """Get the current difficulty modifier to inject into LLM system prompt."""
        return DIFFICULTY_LEVELS[self._level]["modifier"]


# Global registry of per-session engines
_session_engines: dict[str, ProgressionEngine] = {}


def get_engine(session_id: str, initial_level: int = 2) -> ProgressionEngine:
    if session_id not in _session_engines:
        _session_engines[session_id] = ProgressionEngine(initial_level)
    return _session_engines[session_id]


def remove_engine(session_id: str) -> None:
    _session_engines.pop(session_id, None)
