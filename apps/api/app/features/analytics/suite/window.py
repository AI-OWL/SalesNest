"""Shared time-window parsing for analytics suite endpoints."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from app.features.dashboard.types import DateRange

VALID_WINDOWS = frozenset({"7d", "30d", "90d", "ytd", "12m"})
DEFAULT_WINDOW = "30d"


def parse_suite_window(
    window: Optional[str] = None,
    *,
    custom_start: Optional[date] = None,
    custom_end: Optional[date] = None,
) -> DateRange:
    """Resolve a suite window key into a DateRange. Scope never comes from the client."""
    today = date.today()
    key = (window or DEFAULT_WINDOW).strip().lower()

    if key == "custom" and custom_start and custom_end:
        start, end = custom_start, custom_end
        if start > end:
            start, end = end, start
        return DateRange(start=start, end=end)

    if key == "7d":
        return DateRange(start=today - timedelta(days=6), end=today)
    if key == "90d":
        return DateRange(start=today - timedelta(days=89), end=today)
    if key == "ytd":
        return DateRange(start=date(today.year, 1, 1), end=today)
    if key == "12m":
        return DateRange(start=today - timedelta(days=364), end=today)
    # default 30d
    return DateRange(start=today - timedelta(days=29), end=today)


def prior_window(window: DateRange) -> DateRange:
    span = window.days
    return DateRange(
        start=window.start - timedelta(days=span),
        end=window.start - timedelta(days=1),
    )


def last_monday_on_or_before(d: date) -> date:
    return d - timedelta(days=d.weekday())
