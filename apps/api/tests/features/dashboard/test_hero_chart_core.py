"""Unit tests for hero-chart normalization, registry, and defaults edge cases."""

from __future__ import annotations

from datetime import date
from unittest.mock import MagicMock
from uuid import uuid4

from app.features.dashboard.defaults import get_default_metrics_for_admin
from app.features.dashboard.metric_registry import filter_valid_metric_keys
from app.features.dashboard.normalization import normalize_series
from app.features.dashboard.types import TimeSeries, TimeSeriesPoint


def test_filter_valid_metric_keys_strips_deprecated():
    valid, removed = filter_valid_metric_keys(
        ["close_rate", "legacy_metric", "readiness_score", "close_rate"]
    )
    assert valid == ["close_rate", "readiness_score"]
    assert removed == ["legacy_metric"]


def test_normalize_indexed_higher_is_better_uses_benchmark():
    series = TimeSeries(
        points=[
            TimeSeriesPoint(date=date(2026, 1, 1), value=50, sample_size=10),
            TimeSeriesPoint(date=date(2026, 1, 8), value=100, sample_size=10),
        ]
    )
    out = normalize_series(
        series,
        {"higher_is_better": True},
        "indexed",
        benchmark_value=100,
    )
    assert out.points[0].indexed_value == 50.0
    assert out.points[1].indexed_value == 100.0


def test_normalize_indexed_lower_is_better_inverts():
    series = TimeSeries(
        points=[
            TimeSeriesPoint(date=date(2026, 1, 1), value=4, sample_size=5),
            TimeSeriesPoint(date=date(2026, 1, 8), value=8, sample_size=5),
        ]
    )
    out = normalize_series(
        series,
        {"higher_is_better": False},
        "indexed",
        benchmark_value=8,
    )
    assert out.points[0].indexed_value == 100.0
    assert out.points[1].indexed_value == 100.0


def test_normalize_unbenchmarked_falls_back_to_historical_range():
    series = TimeSeries(
        points=[
            TimeSeriesPoint(date=date(2026, 1, 1), value=10, sample_size=4),
            TimeSeriesPoint(date=date(2026, 1, 8), value=30, sample_size=4),
        ]
    )
    out = normalize_series(
        series,
        {"higher_is_better": True},
        "indexed",
        benchmark_value=None,
    )
    assert out.points[0].indexed_value == 0.0
    assert out.points[1].indexed_value == 100.0


def test_normalize_raw_leaves_indexed_none():
    series = TimeSeries(points=[TimeSeriesPoint(date=date(2026, 1, 1), value=12, sample_size=2)])
    out = normalize_series(series, {"higher_is_better": True}, "raw")
    assert out.points[0].indexed_value is None
    assert out.points[0].value == 12


def test_default_metrics_falls_back_when_all_saved_are_deprecated(monkeypatch):
    db = MagicMock()
    org = uuid4()
    user = uuid4()

    monkeypatch.setattr(
        "app.features.dashboard.defaults.get_saved_chart_preference",
        lambda *_a, **_k: {"selected_metrics": ["gone_a", "gone_b"]},
    )
    monkeypatch.setattr(
        "app.features.dashboard.defaults.count_reps_in_active_ramp_window",
        lambda *_a, **_k: 0,
    )
    result = get_default_metrics_for_admin(db, org, org, user)
    assert result == ["close_rate", "revenue_per_rep"]


def test_default_metrics_ramp_path(monkeypatch):
    db = MagicMock()
    org = uuid4()
    user = uuid4()
    monkeypatch.setattr(
        "app.features.dashboard.defaults.get_saved_chart_preference",
        lambda *_a, **_k: None,
    )
    monkeypatch.setattr(
        "app.features.dashboard.defaults.count_reps_in_active_ramp_window",
        lambda *_a, **_k: 5,
    )
    result = get_default_metrics_for_admin(db, org, org, user)
    assert result == ["ramp_speed", "readiness_score"]
