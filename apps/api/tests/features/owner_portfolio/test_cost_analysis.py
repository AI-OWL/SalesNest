from datetime import datetime, timezone

from app.features.owner_portfolio.cost_analysis import (
    TREND_MONTHS,
    _minutes,
    _month_key,
    _month_starts,
)


def test_month_starts_walks_back_across_year_boundary():
    now = datetime(2026, 2, 17, 9, 30, tzinfo=timezone.utc)
    starts = _month_starts(now, TREND_MONTHS)

    assert len(starts) == TREND_MONTHS
    assert [_month_key(s) for s in starts] == [
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02",
    ]
    assert all(s.day == 1 and s.hour == 0 for s in starts)


def test_minutes_rounds_to_one_decimal():
    assert _minutes(None) == 0
    assert _minutes(90) == 1.5
    assert _minutes(100) == 1.7
