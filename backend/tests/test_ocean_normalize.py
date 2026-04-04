import pytest

from app.utils.ocean_normalize import normalize_big5_traits_dict, normalize_ocean_score


def test_ocean_score_normalization() -> None:
    for score in [0.0, 0.5, 1.0, 0.85]:
        result = normalize_ocean_score(score)
        assert 0 <= result <= 100
    assert normalize_ocean_score(12.0) == 12.0
    assert normalize_ocean_score(85.0) == 85.0
    assert normalize_ocean_score(1200.0) == 12.0


def test_big5_dict() -> None:
    d = normalize_big5_traits_dict({"openness": 0.8, "conscientiousness": 90, "extraversion": 1200})
    assert d is not None
    assert d["openness"] == 80.0
    assert d["conscientiousness"] == 90.0
    assert d["extraversion"] == 12.0
