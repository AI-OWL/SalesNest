"""Unit tests for analytics_v2 metrics helpers."""

from datetime import date

import pytest

from app.features.analytics_v2.metrics import (
    delta_pair,
    mean_or_none,
    nearest_rank_percentile,
    null_if_insufficient,
    prior_window,
    ramp_status,
    score_improvement,
    suggest_granularity,
    voice_range_status,
)


def test_null_if_insufficient_never_zeros_missing():
    assert null_if_insufficient(None, 10) is None
    assert null_if_insufficient(12.0, 2) is None
    assert null_if_insufficient(12.0, 3) == 12.0


def test_mean_or_none_empty():
    assert mean_or_none([]) is None
    assert mean_or_none([10.0, 20.0]) == 15.0


def test_nearest_rank_percentile():
    data = [1.0, 2.0, 3.0, 4.0]
    assert nearest_rank_percentile(data, 50) == 2.0
    assert nearest_rank_percentile(data, 100) == 4.0
    assert nearest_rank_percentile([], 50) is None
    with pytest.raises(ValueError):
        nearest_rank_percentile(data, 0)


def test_prior_window_equal_length():
    assert prior_window(date(2026, 11, 1), date(2026, 11, 30)) == (
        date(2026, 10, 2),
        date(2026, 10, 31),
    )


def test_suggest_granularity():
    assert suggest_granularity(date(2026, 11, 1), date(2026, 11, 7)) == "day"
    assert suggest_granularity(date(2026, 9, 1), date(2026, 11, 1)) == "week"
    assert suggest_granularity(date(2026, 1, 1), date(2026, 11, 1)) == "month"


def test_score_improvement():
    assert score_improvement([50, 50, 50], [60, 60, 60]) == 10.0
    assert score_improvement([], [60]) is None


def test_delta_pair():
    assert delta_pair(110, 100) == (10, 10.0)
    assert delta_pair(None, 100) == (None, None)


def test_ramp_status():
    assert ramp_status(10, 45, expected_modules_at_day=6.5) == "ahead"
    assert ramp_status(6, 45, expected_modules_at_day=6.5) == "on_track"
    assert ramp_status(2, 45, expected_modules_at_day=6.5) == "behind"


def test_voice_range_status():
    assert voice_range_status(150, 130, 170) == "in_range"
    assert voice_range_status(128, 130, 170) == "watch"
    assert voice_range_status(100, 130, 170) == "out_of_range"
    assert voice_range_status(None, 130, 170) is None
