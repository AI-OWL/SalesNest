"""Detect fast rep pace and suggest shorter bot turns."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class PaceDetector:
    """Rolling window of recent user-turn durations (seconds)."""

    turn_durations: list[float] = field(default_factory=list)
    _window: int = 5

    def record_turn(self, duration_seconds: float) -> None:
        d = max(0.0, float(duration_seconds))
        self.turn_durations.append(d)
        while len(self.turn_durations) > self._window:
            self.turn_durations.pop(0)

    def is_fast_paced(self) -> bool:
        if len(self.turn_durations) < 2:
            return False
        avg = sum(self.turn_durations) / len(self.turn_durations)
        return avg < 6.0

    def suggested_max_tokens(self, default_max: int) -> int:
        if self.is_fast_paced():
            return min(default_max, 60)
        return default_max

    def min_wait_ms_floor(self) -> int:
        # Was 300ms for "fast" users — stacked with phase min-wait and felt like random long pauses.
        return 0
