"""Shared analytics metric definitions (deterministic; no LLM numbers).

Unknown = None (API) → "—" in UI. Never coerce missing to 0 for averages/rates.
Percentiles use nearest-rank: ceil(p/100 * N), 1-indexed into a sorted ascending list.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Literal, Optional, Sequence, TypeVar

T = TypeVar("T")

DEFAULT_MIN_SAMPLE = 3
DEFAULT_READY_SCORE_THRESHOLD = 70.0
HATCH_MODULE_COUNT = 13
PREVIOUS_PERIOD_EQUAL_LENGTH = True

RampStatus = Literal["ahead", "on_track", "behind"]
VoiceRangeStatus = Literal["in_range", "watch", "out_of_range"]

# Default healthy ranges for Voice Delivery (overridable per org settings).
DEFAULT_VOICE_HEALTHY_RANGES: dict[str, tuple[float, float]] = {
    "wpm": (130.0, 170.0),
    "fillers_per_min": (0.0, 5.0),
    "talk_ratio_pct": (40.0, 55.0),
    "longest_monologue_s": (0.0, 90.0),
    "latency_median_s": (0.5, 2.0),
    "interruptions": (0.0, 3.0),
    "pitch_var_rel": (0.05, 0.35),
}


@dataclass(frozen=True)
class MetricValue:
    """A KPI-ready value with sample size and optional compare delta."""

    value: Optional[float]
    n: int
    delta_abs: Optional[float] = None
    delta_pct: Optional[float] = None
    higher_is_better: bool = True

    @property
    def sufficient(self) -> bool:
        return self.n >= DEFAULT_MIN_SAMPLE and self.value is not None


def null_if_insufficient(
    value: Optional[float], n: int, *, min_sample: int = DEFAULT_MIN_SAMPLE
) -> Optional[float]:
    if value is None or n < min_sample:
        return None
    return value


def mean_or_none(values: Sequence[float]) -> Optional[float]:
    if not values:
        return None
    return sum(values) / len(values)


def nearest_rank_percentile(sorted_asc: Sequence[float], p: float) -> Optional[float]:
    """Nearest-rank percentile. `sorted_asc` must be sorted ascending. p in (0, 100]."""
    if not sorted_asc:
        return None
    if p <= 0 or p > 100:
        raise ValueError("percentile p must be in (0, 100]")
    n = len(sorted_asc)
    rank = max(1, math.ceil((p / 100.0) * n))
    return float(sorted_asc[rank - 1])


def prior_window(start: date, end: date) -> tuple[date, date]:
    """Equal-length window immediately before [start, end] (inclusive day span)."""
    days = (end - start).days + 1
    prior_end = start - timedelta(days=1)
    prior_start = prior_end - timedelta(days=days - 1)
    return prior_start, prior_end


def suggest_granularity(start: date, end: date) -> Literal["day", "week", "month"]:
    days = (end - start).days + 1
    if days <= 14:
        return "day"
    if days <= 90:
        return "week"
    return "month"


def is_active_rep(completed_sessions_in_period: int) -> bool:
    return completed_sessions_in_period >= 1


def practice_hours(total_seconds: int) -> Optional[float]:
    if total_seconds <= 0:
        return None
    return round(total_seconds / 3600.0, 1)


def overall_pct(scores: Sequence[float]) -> Optional[float]:
    return mean_or_none(list(scores))


def frequency_sessions_per_rep_per_week(sessions: int, active_weeks: int) -> Optional[float]:
    if active_weeks <= 0 or sessions <= 0:
        return None
    return sessions / float(active_weeks)


def score_improvement(first_n: Sequence[float], last_n: Sequence[float]) -> Optional[float]:
    """Mean(last N) − mean(first N). None if either side empty."""
    a = mean_or_none(list(first_n))
    b = mean_or_none(list(last_n))
    if a is None or b is None:
        return None
    return b - a


def delta_pair(
    current: Optional[float], prior: Optional[float]
) -> tuple[Optional[float], Optional[float]]:
    if current is None or prior is None:
        return None, None
    abs_d = current - prior
    if prior == 0:
        return abs_d, None
    return abs_d, (abs_d / abs(prior)) * 100.0


def ramp_status(
    modules_completed: int,
    days_since_join: int,
    *,
    expected_modules_at_day: float,
    tolerance_modules: float = 1.0,
) -> RampStatus:
    if days_since_join < 0:
        days_since_join = 0
    gap = modules_completed - expected_modules_at_day
    if gap > tolerance_modules:
        return "ahead"
    if gap < -tolerance_modules:
        return "behind"
    return "on_track"


def expected_modules_linear(
    days_since_join: int, *, target_days: int = 90, module_count: int = HATCH_MODULE_COUNT
) -> float:
    """Configurable expected-pace curve (linear default to all modules in target_days)."""
    if target_days <= 0:
        return float(module_count)
    frac = min(1.0, max(0.0, days_since_join / float(target_days)))
    return frac * module_count


def voice_range_status(
    value: Optional[float],
    low: float,
    high: float,
    *,
    watch_pad_pct: float = 0.1,
) -> Optional[VoiceRangeStatus]:
    if value is None:
        return None
    span = max(high - low, 1e-6)
    pad = span * watch_pad_pct
    if low <= value <= high:
        return "in_range"
    if (low - pad) <= value <= (high + pad):
        return "watch"
    return "out_of_range"


def as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


# Ramp milestones (days since joining) — measured, not stored as labels only.
RAMP_MILESTONES = ("M1", "M2", "M3", "M4", "M5")
# M1 first completed session
# M2 first module certified
# M3 5 modules completed
# M4 all 13 modules completed
# M5 Ready: overall % >= threshold across last 3 scored sessions
