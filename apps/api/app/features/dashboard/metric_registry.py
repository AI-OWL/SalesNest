"""Config-driven registry of plottable overview metrics.

Adding a metric = one entry here + implementing its compute_fn.
Chart serving / normalization code must not hardcode metric keys.
"""

from __future__ import annotations

from typing import Any, Callable, Optional

from .types import DateRange, TimeSeries

ComputeFn = Callable[..., TimeSeries]
BenchmarkFn = Callable[..., Optional[float]]

METRIC_REGISTRY: dict[str, dict[str, Any]] = {
    "close_rate": {
        "label": "Close Rate",
        "unit": "percent",
        "compute_fn": "compute_close_rate",
        "benchmark_fn": "get_close_rate_target",
        "higher_is_better": True,
        "available_for_cohort_aggregation": True,
    },
    "ramp_speed": {
        "label": "Ramp Speed",
        "unit": "weeks",
        "compute_fn": "compute_ramp_speed",
        "benchmark_fn": "get_ramp_benchmark",
        "higher_is_better": False,
        "available_for_cohort_aggregation": True,
    },
    "practice_activity": {
        "label": "Practice Activity",
        "unit": "index",
        "compute_fn": "compute_practice_activity_index",
        "benchmark_fn": None,
        "higher_is_better": True,
        "available_for_cohort_aggregation": True,
    },
    "revenue_per_rep": {
        "label": "Revenue per Rep",
        "unit": "currency",
        "compute_fn": "compute_revenue_per_rep",
        "benchmark_fn": "get_revenue_target",
        "higher_is_better": True,
        "available_for_cohort_aggregation": True,
    },
    "readiness_score": {
        "label": "Readiness Score",
        "unit": "index",
        "compute_fn": "compute_readiness_score",
        "benchmark_fn": "get_readiness_target",
        "higher_is_better": True,
        "available_for_cohort_aggregation": True,
    },
}


def is_registered_metric(key: str) -> bool:
    return key in METRIC_REGISTRY


def filter_valid_metric_keys(keys: list[str]) -> tuple[list[str], list[str]]:
    """Return (valid_keys, deprecated_keys) preserving order; drops unknowns."""
    valid: list[str] = []
    deprecated: list[str] = []
    seen: set[str] = set()
    for key in keys:
        if key in seen:
            continue
        seen.add(key)
        if key in METRIC_REGISTRY:
            valid.append(key)
        else:
            deprecated.append(key)
    return valid, deprecated


def get_metric_config(key: str) -> dict[str, Any]:
    if key not in METRIC_REGISTRY:
        raise KeyError(f"Unknown metric: {key}")
    return METRIC_REGISTRY[key]
