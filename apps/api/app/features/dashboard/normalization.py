"""Normalize metric series onto a comparable 0–100 scale for multi-metric charts."""

from __future__ import annotations

from typing import Any, Optional

from .types import TimeSeries, TimeSeriesPoint


def scale_to_historical_range(value: float, series: TimeSeries) -> float:
    vals = series.values
    if not vals:
        return 0.0
    lo, hi = min(vals), max(vals)
    if hi <= lo:
        return 100.0 if value >= hi else 0.0
    return max(0.0, min(100.0, ((value - lo) / (hi - lo)) * 100.0))


def invert_scale_to_historical_range(value: float, series: TimeSeries) -> float:
    """Lower-is-better → higher indexed value when the raw value is smaller."""
    vals = series.values
    if not vals:
        return 0.0
    lo, hi = min(vals), max(vals)
    if hi <= lo:
        return 100.0
    # Invert: lo maps to 100, hi maps to 0.
    return max(0.0, min(100.0, ((hi - value) / (hi - lo)) * 100.0))


def normalize_series(
    series: TimeSeries,
    metric_config: dict[str, Any],
    mode: str,
    *,
    benchmark_value: Optional[float] = None,
) -> TimeSeries:
    """
    mode = 'raw' (single metric selected, show actual units)
         | 'indexed' (2+ metrics selected, normalize to comparable scale)
    """
    if mode == "raw":
        for point in series.points:
            point.indexed_value = None
        return series

    higher_is_better = bool(metric_config.get("higher_is_better", True))
    benchmark = (
        benchmark_value if benchmark_value is not None else metric_config.get("benchmark_value")
    )

    for point in series.points:
        if point.sample_size <= 0:
            point.indexed_value = None
            continue
        if higher_is_better:
            if benchmark and benchmark > 0:
                point.indexed_value = min(100.0, (point.value / benchmark) * 100.0)
            else:
                point.indexed_value = scale_to_historical_range(point.value, series)
        else:
            if benchmark and benchmark > 0 and point.value > 0:
                point.indexed_value = min(100.0, (benchmark / point.value) * 100.0)
            else:
                point.indexed_value = invert_scale_to_historical_range(point.value, series)
    return series


def pick_display_value(point: TimeSeriesPoint, mode: str) -> Optional[float]:
    if point.sample_size <= 0:
        return None
    if mode == "indexed":
        return point.indexed_value
    return point.value
