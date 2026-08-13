"""Resolve admin analytics time windows from preset days or explicit dates."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Optional

MAX_RANGE_DAYS = 365
# Learn / practice analytics may need longer windows so History and KPIs stay aligned.
MAX_ALL_TIME_RANGE_DAYS = 3650


@dataclass(frozen=True)
class AnalyticsWindow:
    start: date
    end: date
    days: int

    @property
    def start_dt(self) -> datetime:
        return datetime.combine(self.start, datetime.min.time(), tzinfo=timezone.utc)

    @property
    def end_dt(self) -> datetime:
        return datetime.combine(
            self.end, datetime.max.time().replace(microsecond=0), tzinfo=timezone.utc
        )

    @property
    def prior_start_dt(self) -> datetime:
        """Start of the comparison window immediately before this range."""
        span = timedelta(days=self.days)
        return self.start_dt - span


def resolve_analytics_window(
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    *,
    all_time: bool = False,
) -> AnalyticsWindow:
    today = date.today()

    if all_time:
        start = date(2000, 1, 1)
        end = today
        span = (end - start).days + 1
        return AnalyticsWindow(start=start, end=end, days=max(1, span))

    if start_date is not None and end_date is not None:
        start = start_date
        end = end_date
        if start > end:
            start, end = end, start
        span = (end - start).days + 1
        if span > MAX_ALL_TIME_RANGE_DAYS:
            start = end - timedelta(days=MAX_ALL_TIME_RANGE_DAYS - 1)
            span = MAX_ALL_TIME_RANGE_DAYS
        span = max(1, span)
        return AnalyticsWindow(start=start, end=end, days=span)

    days = max(1, min(int(range_days or 30), MAX_RANGE_DAYS))
    end = today
    start = today - timedelta(days=days - 1)
    return AnalyticsWindow(start=start, end=end, days=days)
