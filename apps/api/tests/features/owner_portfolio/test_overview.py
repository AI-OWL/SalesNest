from uuid import uuid4

from app.features.owner_portfolio.overview import (
    _build_series,
    _health_delta_7d,
    build_store_snapshots,
    compute_health_score,
    health_band,
)
from app.features.owner_portfolio.schemas import StoreRowOut
from app.models.organizations import Organization


def _store(**kwargs) -> StoreRowOut:
    defaults = dict(
        dealership_id=uuid4(),
        dealership_name="Test Store",
        brand="Kia",
        active_new_hires=4,
        avg_onboarding_days=14.0,
        module_completion_pct=80.0,
        avg_quiz_score=85.0,
        high_risk_dropoffs=0,
        risk="Low",
        lead_to_sale_pct=18.0,
        csi_score=88.0,
        dna_completion_pct=75.0,
    )
    defaults.update(kwargs)
    return StoreRowOut(**defaults)


def test_health_score_healthy_store():
    score = compute_health_score(_store())
    assert score >= 75
    assert health_band(score) == "green"


def test_health_score_on_fire_store():
    score = compute_health_score(
        _store(
            module_completion_pct=18,
            high_risk_dropoffs=6,
            avg_onboarding_days=30,
            risk="High",
            avg_quiz_score=55,
            dna_completion_pct=20,
        )
    )
    assert score < 50
    assert health_band(score) == "red"


def test_snapshots_sorted_worst_first():
    bad_id = uuid4()
    good_id = uuid4()
    stores = [
        _store(dealership_id=good_id, dealership_name="Good", module_completion_pct=90),
        _store(
            dealership_id=bad_id,
            dealership_name="Bad",
            module_completion_pct=20,
            high_risk_dropoffs=5,
            risk="High",
            avg_onboarding_days=28,
        ),
    ]
    units = [
        Organization(id=good_id, name="Good", location_region="TX"),
        Organization(id=bad_id, name="Bad", location_region="FL"),
    ]
    snaps = build_store_snapshots(stores, units, {})
    assert snaps[0].dealership_name == "Bad"
    assert snaps[0].health_score <= snaps[1].health_score
    assert snaps[0].flagged_reps == 5
    assert snaps[0].module_completion_pct == 20
    assert snaps[0].trend_7d == 0
    assert snaps[1].trend_7d == 0


def test_health_delta_zero_without_lms_history():
    assert _health_delta_7d(_store(), [], []) == 0


def test_trend_series_is_flat_without_lms_history():
    store = _store()
    series = _build_series([store], {}, 9, yoy=False)
    assert series
    assert len({p.readiness for p in series}) == 1
    assert all(p.turnover_rate == 0 for p in series)
