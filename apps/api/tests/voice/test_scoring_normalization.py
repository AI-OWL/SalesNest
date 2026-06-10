import pytest

from app.features.scoring.normalization import (
    coerce_dimension_to_0_100,
    normalize_score,
    sanitize_score_dict,
)


def test_normalize_score_midpoint():
    assert normalize_score(50.0, 0.0, 100.0) == 50.0


def test_normalize_score_clamp():
    assert normalize_score(-10.0, 0.0, 100.0) == 0.0
    assert normalize_score(200.0, 0.0, 100.0) == 100.0


def test_normalize_score_equal_bounds():
    assert normalize_score(3.0, 5.0, 5.0) == 50.0


def test_coerce_scale_variants():
    assert coerce_dimension_to_0_100(0.85) == 85.0
    assert coerce_dimension_to_0_100(85.0) == 85.0
    assert coerce_dimension_to_0_100(850.0) == 85.0


def test_sanitize_score_dict_keys():
    d = sanitize_score_dict({"tonality": 1200.0, "pacing": "70", "overall": 1.0})
    assert 0 <= d["tonality"] <= 100
    assert 0 <= d["pacing"] <= 100
    assert d["overall"] == 100.0
