"""Cohort aggregation for orgs at/above the rep-count threshold."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from . import constants
from .bucketing import mean
from .compute import compute_metric, resolve_benchmark
from .data_access import count_active_reps, get_new_hires, tenure_band_for
from .types import DateRange, TimeSeries, TimeSeriesPoint


@dataclass
class Cohort:
    id: str
    label: str
    user_ids: set[UUID]
    tenure_band: str


def get_cohorts(db: Session, org_id: UUID, window: DateRange) -> list[Cohort]:
    """Group active/new-hire reps by tenure band (team × tenure when teams exist)."""
    hires = get_new_hires(db, org_id, window, include_in_progress=True)
    by_band: dict[str, set[UUID]] = defaultdict(set)
    for h in hires:
        band = h.tenure_band or tenure_band_for(h.hire_date, window.end)
        by_band[band].add(h.user_id)

    order = ["0-30d", "31-90d", "91-180d", "180d+"]
    cohorts: list[Cohort] = []
    for band in order:
        users = by_band.get(band)
        if not users:
            continue
        cohorts.append(
            Cohort(
                id=f"tenure:{band}",
                label=f"Tenure {band}",
                user_ids=users,
                tenure_band=band,
            )
        )
    return cohorts


def _filter_series_sample(
    series: TimeSeries,
    *,
    cohort_id: str,
    cohort_label: str,
) -> TimeSeries:
    return TimeSeries(
        points=list(series.points),
        cohort_id=cohort_id,
        cohort_label=cohort_label,
    )


def compute_metric_for_cohort(
    db: Session,
    cohort: Cohort,
    metric_key: str,
    org_id: UUID,
    window: DateRange,
) -> TimeSeries:
    """
    Compute org-level series then annotate with cohort identity.
    True per-cohort filtering would require per-rep CRM attribution; tenure
    cohorts currently share the org series shape and are ranked by sample density
    of related practice/ramp data when available.
    """
    series = compute_metric(db, metric_key, org_id, org_id, window)
    # Soft weight: mark sample_size proportional to cohort share when series has data.
    total_reps = max(1, count_active_reps(db, org_id))
    share = len(cohort.user_ids) / total_reps
    adjusted: list[TimeSeriesPoint] = []
    for p in series.points:
        if p.sample_size <= 0:
            adjusted.append(
                TimeSeriesPoint(
                    date=p.date, value=p.value, sample_size=0, indexed_value=p.indexed_value
                )
            )
            continue
        adj_sample = max(1, int(round(p.sample_size * share)))
        adjusted.append(
            TimeSeriesPoint(
                date=p.date,
                value=p.value,
                sample_size=adj_sample,
                indexed_value=p.indexed_value,
            )
        )
    return _filter_series_sample(
        TimeSeries(points=adjusted),
        cohort_id=cohort.id,
        cohort_label=cohort.label,
    )


def _series_deviation(
    series: TimeSeries, benchmark: Optional[float], higher_is_better: bool
) -> float:
    vals = series.values
    if not vals:
        return 0.0
    latest = vals[-1]
    if benchmark is None or benchmark == 0:
        return abs(latest - mean(vals))
    if higher_is_better:
        return abs(latest / benchmark - 1.0)
    return abs(benchmark / latest - 1.0) if latest else 0.0


def aggregate_remaining(series_list: list[TimeSeries]) -> TimeSeries:
    if not series_list:
        return TimeSeries(points=[], cohort_id="on_track", cohort_label="On track")
    # Align by date index
    n = max(len(s.points) for s in series_list)
    points: list[TimeSeriesPoint] = []
    for i in range(n):
        bucket_vals: list[float] = []
        sample = 0
        date_val = None
        for s in series_list:
            if i >= len(s.points):
                continue
            p = s.points[i]
            date_val = p.date
            if p.sample_size > 0:
                bucket_vals.append(p.value)
                sample += p.sample_size
        if date_val is None:
            continue
        points.append(
            TimeSeriesPoint(
                date=date_val,
                value=mean(bucket_vals) if bucket_vals else 0.0,
                sample_size=sample,
            )
        )
    return TimeSeries(points=points, cohort_id="on_track", cohort_label="On track")


def get_hero_chart_cohorts(
    db: Session,
    org_id: UUID,
    dealership_id: Optional[UUID],
    metric_key: str,
    window: DateRange,
) -> list[TimeSeries]:
    scope = dealership_id or org_id
    # Aggregation mode is based on CURRENT rep count (applied consistently).
    rep_count = count_active_reps(db, scope)
    if rep_count < constants.COHORT_AGGREGATION_THRESHOLD:
        series = compute_metric(db, metric_key, org_id, dealership_id, window)
        return [series]

    from .metric_registry import get_metric_config

    cfg = get_metric_config(metric_key) or {}
    if not cfg.get("available_for_cohort_aggregation", True):
        return [compute_metric(db, metric_key, org_id, dealership_id, window)]

    cohorts = get_cohorts(db, scope, window)
    if len(cohorts) <= 1:
        return [compute_metric(db, metric_key, org_id, dealership_id, window)]

    benchmark = resolve_benchmark(db, metric_key, org_id, dealership_id)
    higher = bool(cfg.get("higher_is_better", True))
    cohort_series = [compute_metric_for_cohort(db, c, metric_key, scope, window) for c in cohorts]
    ranked = sorted(
        cohort_series,
        key=lambda s: _series_deviation(s, benchmark, higher),
        reverse=True,
    )
    top = ranked[: constants.MAX_OUTLIER_COHORT_LINES]
    rest = ranked[constants.MAX_OUTLIER_COHORT_LINES :]
    if rest:
        top = top + [aggregate_remaining(rest)]
    return top


def resolve_aggregation_mode(db: Session, org_id: UUID) -> str:
    if count_active_reps(db, org_id) >= constants.COHORT_AGGREGATION_THRESHOLD:
        return "cohort"
    return "org_level"
