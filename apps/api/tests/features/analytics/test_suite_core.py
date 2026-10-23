"""Unit tests for analytics suite helpers (no DB, no dummy display values)."""

from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

from app.features.analytics.suite.hire_pipeline import (
    HireProgressRow,
    stage_conversions,
    stage_counts,
)
from app.features.analytics.suite.risk import compute_risk_status, score_band
from app.features.analytics.suite.window import parse_suite_window, prior_window


def _hire(**kwargs) -> HireProgressRow:
    defaults = dict(
        user_id=uuid4(),
        name="Alex",
        hire_date=date.today() - timedelta(days=10),
        hatch_started=True,
        modules_pct=0.6,
        capstone_attempts=1,
        certified=False,
        performing_at_target=False,
        dropped=False,
        weeks_elapsed=1.4,
        in_progress=True,
    )
    defaults.update(kwargs)
    return HireProgressRow(**defaults)


def test_stage_counts_are_monotonic_subset():
    hires = [
        _hire(hatch_started=False, modules_pct=0, capstone_attempts=0),
        _hire(modules_pct=0.4, capstone_attempts=0),
        _hire(modules_pct=0.8, capstone_attempts=2, certified=True, performing_at_target=True),
    ]
    counts = stage_counts(hires)
    assert counts["new_hire"] == 3
    assert counts["hatch_started"] == 2
    assert counts["modules_50pct"] == 1
    assert counts["capstone_attempted"] == 1
    assert counts["certified"] == 1
    assert counts["performing_at_target"] == 1


def test_stage_conversions_none_when_zero_denom():
    counts = stage_counts([])
    conv = stage_conversions(counts)
    assert all(pct is None for _, _, pct in conv)


def test_risk_stale_is_at_risk():
    status = compute_risk_status(
        score=80,
        prior_score=80,
        last_active_at=datetime(2020, 1, 1, tzinfo=timezone.utc),
        weeks_since_hire=20,
        graduated=True,
        now=datetime(2026, 10, 18, tzinfo=timezone.utc),
    )
    assert status == "at_risk"


def test_risk_ramping_when_recent_and_not_graduated():
    now = datetime(2026, 10, 18, tzinfo=timezone.utc)
    status = compute_risk_status(
        score=72,
        prior_score=70,
        last_active_at=now,
        weeks_since_hire=2,
        graduated=False,
        now=now,
    )
    assert status == "ramping"


def test_score_band():
    assert score_band(None) == "none"
    assert score_band(90) == "strong"
    assert score_band(70) == "ok"
    assert score_band(50) == "weak"


def test_window_prior_same_length():
    w = parse_suite_window("30d")
    p = prior_window(w)
    assert p.days == w.days
    assert p.end < w.start
