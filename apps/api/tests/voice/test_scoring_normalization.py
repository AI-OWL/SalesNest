import pytest

from app.features.scoring.normalization import (
    coerce_dimension_to_0_100,
    normalize_objections,
    normalize_score,
    objection_handling_from_details,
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


def test_normalize_objections_recomputes_totals_from_details():
    raw = {
        "total_raised": 3,
        "total_overcome": 0,
        "details": [
            {"objection": "budget", "overcome": True, "rep_response": "ROI"},
            {"objection": "timing", "overcome": True, "rep_response": "this quarter"},
            {"objection": "competitor", "overcome": False, "rep_response": "ok"},
        ],
    }
    out = normalize_objections(raw)
    assert out["total_raised"] == 3
    assert out["total_overcome"] == 2


def test_normalize_objections_handles_handled_alias():
    out = normalize_objections(
        {
            "total_raised": 0,
            "total_overcome": 0,
            "details": [{"objection": "price", "handled": True}],
        }
    )
    assert out["total_raised"] == 1
    assert out["total_overcome"] == 1
    assert out["details"][0]["overcome"] is True


def test_objection_handling_from_details_lifts_zeroed_score():
    objections = normalize_objections(
        {
            "details": [
                {"objection": "a", "overcome": True},
                {"objection": "b", "overcome": True},
            ]
        }
    )
    score = objection_handling_from_details(objections)
    assert score is not None
    assert score >= 80.0
