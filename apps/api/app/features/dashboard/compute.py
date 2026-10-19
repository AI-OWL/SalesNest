"""Auditable metric compute + benchmark functions (no LLM)."""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta
from typing import Callable, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from . import constants
from .bucketing import bucket_by_day_or_week, empty_series, mean, week_start
from .data_access import (
    get_active_rep_count,
    get_crm_deals,
    get_deal_size_avg,
    get_new_hires,
    get_owner_close_rate_pct,
    get_practice_scores,
    get_practice_session_counts,
    trailing_practice_baseline,
)
from .types import DateRange, TimeSeries


def compute_close_rate(
    db: Session,
    org_id: UUID,
    dealership_id: Optional[UUID],
    window: DateRange,
) -> TimeSeries:
    scope = dealership_id or org_id
    deals = get_crm_deals(db, scope, window)

    def agg(cohort: list) -> tuple[float, int]:
        closed = [d for d in cohort if d.outcome in {"won", "lost"}]
        if not closed:
            return 0.0, 0
        won = sum(1 for d in closed if d.outcome == "won")
        return won / len(closed), len(closed)

    return bucket_by_day_or_week(
        deals,
        window,
        date_fn=lambda d: d.close_date,
        agg_fn=agg,
    )


def compute_ramp_speed(
    db: Session,
    org_id: UUID,
    dealership_id: Optional[UUID],
    window: DateRange,
) -> TimeSeries:
    scope = dealership_id or org_id
    hires = get_new_hires(db, scope, window, include_in_progress=True)
    # Exclude in-progress from the average (do not skew with incomplete ramps).
    completed = [h for h in hires if not h.in_progress and h.ramp_weeks is not None]

    def agg(cohort: list) -> tuple[float, int]:
        vals = [h.ramp_weeks for h in cohort if h.ramp_weeks is not None]
        if not vals:
            return 0.0, 0
        return mean(vals), len(vals)

    # Bucket by graduation week (hire + ramp), falling back to hire week.
    def item_date(h):
        if h.ramp_weeks is not None:
            return h.hire_date + timedelta(weeks=h.ramp_weeks)
        return h.hire_date

    return bucket_by_day_or_week(
        completed,
        window,
        date_fn=item_date,
        agg_fn=agg,
        force="week",
    )


def compute_practice_activity_index(
    db: Session,
    org_id: UUID,
    dealership_id: Optional[UUID],
    window: DateRange,
) -> TimeSeries:
    scope = dealership_id or org_id
    raw = get_practice_session_counts(db, scope, window)
    rep_count = max(1, get_active_rep_count(db, scope, window))
    baseline = trailing_practice_baseline(
        db,
        scope,
        window.end,
        trailing_days=constants.PRACTICE_ACTIVITY_TRAILING_DAYS,
    )
    baseline = max(baseline, 0.01)
    w_sess = constants.PRACTICE_ACTIVITY_WEIGHTS["sessions_vs_trailing"]
    w_cov = constants.PRACTICE_ACTIVITY_WEIGHTS["rep_coverage"]

    by_week: dict = defaultdict(list)
    for row in raw:
        by_week[week_start(row.session_date)].append(row)

    from .bucketing import iter_bucket_starts
    from .types import TimeSeriesPoint

    points: list[TimeSeriesPoint] = []
    for start in iter_bucket_starts(window, by="week"):
        cohort = by_week.get(start, [])
        if not cohort:
            points.append(TimeSeriesPoint(date=start, value=0.0, sample_size=0))
            continue
        sessions = len(cohort)
        unique_reps = len({r.user_id for r in cohort})
        sessions_per_rep = sessions / rep_count
        sess_norm = min(1.0, sessions_per_rep / baseline)
        coverage = unique_reps / rep_count
        index = (w_sess * sess_norm + w_cov * coverage) * 100.0
        points.append(
            TimeSeriesPoint(
                date=start,
                value=round(index, 2),
                sample_size=sessions,
            )
        )
    return TimeSeries(points=points)


def compute_revenue_per_rep(
    db: Session,
    org_id: UUID,
    dealership_id: Optional[UUID],
    window: DateRange,
) -> TimeSeries:
    scope = dealership_id or org_id
    deals = get_crm_deals(db, scope, window, status="won")
    rep_count = max(1, get_active_rep_count(db, scope, window))
    avg_deal = get_deal_size_avg(db, scope) or 0.0

    def deal_value(d) -> float:
        if d.amount is not None:
            return float(d.amount)
        return float(avg_deal)

    def agg(cohort: list) -> tuple[float, int]:
        if not cohort:
            return 0.0, 0
        total = sum(deal_value(x) for x in cohort)
        return total / rep_count, len(cohort)

    return bucket_by_day_or_week(
        deals,
        window,
        date_fn=lambda d: d.close_date,
        agg_fn=agg,
        force="week",
    )


def compute_readiness_score(
    db: Session,
    org_id: UUID,
    dealership_id: Optional[UUID],
    window: DateRange,
) -> TimeSeries:
    scope = dealership_id or org_id
    scores = get_practice_scores(db, scope, window, dimension="overall_skill")

    def agg(cohort: list) -> tuple[float, int]:
        if not cohort:
            return 0.0, 0
        return mean(s.overall_skill for s in cohort), len(cohort)

    return bucket_by_day_or_week(
        scores,
        window,
        date_fn=lambda s: s.score_date,
        agg_fn=agg,
        force="week",
    )


def get_close_rate_target(
    db: Session, org_id: UUID, dealership_id: Optional[UUID] = None
) -> Optional[float]:
    scope = dealership_id or org_id
    owner_pct = get_owner_close_rate_pct(db, scope)
    if owner_pct is not None:
        # Owner KPI is stored as percent 0–100; normalize to 0–1 fraction.
        return owner_pct / 100.0 if owner_pct > 1 else owner_pct
    return constants.DEFAULT_BENCHMARKS["close_rate"]


def get_ramp_benchmark(
    db: Session, org_id: UUID, dealership_id: Optional[UUID] = None
) -> Optional[float]:
    del db, org_id, dealership_id
    return constants.DEFAULT_BENCHMARKS["ramp_speed"]


def get_revenue_target(
    db: Session, org_id: UUID, dealership_id: Optional[UUID] = None
) -> Optional[float]:
    del db, org_id, dealership_id
    return constants.DEFAULT_BENCHMARKS["revenue_per_rep"]


def get_readiness_target(
    db: Session, org_id: UUID, dealership_id: Optional[UUID] = None
) -> Optional[float]:
    del db, org_id, dealership_id
    return constants.DEFAULT_BENCHMARKS["readiness_score"]


COMPUTE_FNS: dict[str, Callable[..., TimeSeries]] = {
    "compute_close_rate": compute_close_rate,
    "compute_ramp_speed": compute_ramp_speed,
    "compute_practice_activity_index": compute_practice_activity_index,
    "compute_revenue_per_rep": compute_revenue_per_rep,
    "compute_readiness_score": compute_readiness_score,
}

BENCHMARK_FNS: dict[str, Callable[..., Optional[float]]] = {
    "get_close_rate_target": get_close_rate_target,
    "get_ramp_benchmark": get_ramp_benchmark,
    "get_revenue_target": get_revenue_target,
    "get_readiness_target": get_readiness_target,
}


def resolve_compute_fn(name: str) -> Callable[..., TimeSeries]:
    fn = COMPUTE_FNS.get(name)
    if fn is None:
        raise KeyError(f"Unknown compute_fn: {name}")
    return fn


def resolve_benchmark_fn(name: Optional[str]) -> Optional[Callable[..., Optional[float]]]:
    if not name:
        return None
    return BENCHMARK_FNS.get(name)


def compute_metric(
    db: Session,
    metric_key: str,
    org_id: UUID,
    dealership_id: Optional[UUID],
    window: DateRange,
) -> TimeSeries:
    from .metric_registry import get_metric_config

    cfg = get_metric_config(metric_key)
    if not cfg:
        return empty_series(window)
    fn = resolve_compute_fn(cfg["compute_fn"])
    return fn(db, org_id, dealership_id, window)


def resolve_benchmark(
    db: Session,
    metric_key: str,
    org_id: UUID,
    dealership_id: Optional[UUID],
) -> Optional[float]:
    from .metric_registry import get_metric_config

    cfg = get_metric_config(metric_key)
    if not cfg:
        return None
    fn = resolve_benchmark_fn(cfg.get("benchmark_fn"))
    if fn is None:
        return None
    return fn(db, org_id, dealership_id)
