"""Date bucketing helpers for metric time series."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Callable, Iterable, Optional, TypeVar

from .types import DateRange, TimeSeries, TimeSeriesPoint

T = TypeVar("T")


def _as_date(value: date | datetime | None) -> Optional[date]:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).date()
    return value


def week_start(d: date) -> date:
    return d - timedelta(days=d.weekday())


def iter_bucket_starts(window: DateRange, *, by: str) -> list[date]:
    if by == "day":
        step = timedelta(days=1)
        cursor = window.start
        out: list[date] = []
        while cursor <= window.end:
            out.append(cursor)
            cursor += step
        return out

    # week
    cursor = week_start(window.start)
    out = []
    while cursor <= window.end:
        out.append(cursor)
        cursor += timedelta(days=7)
    return out


def choose_bucket_granularity(window: DateRange) -> str:
    return "day" if window.days <= 45 else "week"


def bucket_by_day_or_week(
    items: Iterable[T],
    window: DateRange,
    *,
    date_fn: Callable[[T], date | datetime | None],
    agg_fn: Callable[[list[T]], tuple[float, int]],
    force: Optional[str] = None,
) -> TimeSeries:
    by = force or choose_bucket_granularity(window)
    buckets: dict[date, list[T]] = defaultdict(list)
    for item in items:
        d = _as_date(date_fn(item))
        if d is None or d < window.start or d > window.end:
            continue
        key = d if by == "day" else week_start(d)
        buckets[key].append(item)

    points: list[TimeSeriesPoint] = []
    for start in iter_bucket_starts(window, by=by):
        cohort = buckets.get(start, [])
        if not cohort:
            points.append(TimeSeriesPoint(date=start, value=0.0, sample_size=0))
            continue
        value, sample_size = agg_fn(cohort)
        points.append(TimeSeriesPoint(date=start, value=float(value), sample_size=int(sample_size)))
    return TimeSeries(points=points)


def empty_series(window: DateRange, *, by: Optional[str] = None) -> TimeSeries:
    gran = by or choose_bucket_granularity(window)
    return TimeSeries(
        points=[
            TimeSeriesPoint(date=d, value=0.0, sample_size=0)
            for d in iter_bucket_starts(window, by=gran)
        ]
    )


def mean(values: Iterable[float]) -> float:
    vals = list(values)
    if not vals:
        return 0.0
    return sum(vals) / len(vals)
