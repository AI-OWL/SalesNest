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


def test_snapshot_manager_falls_back_to_dealership_contact():
    store_id = uuid4()
    store = _store(dealership_id=store_id, dealership_name="Kia of Austin")
    unit = Organization(
        id=store_id,
        name="Kia of Austin",
        location_region="TX",
        settings={"contact_name": "Maya Ortiz", "contact_email": "maya@demo.test"},
    )
    snap = build_store_snapshots([store], [unit], {}, {})[0]
    assert snap.manager_name == "Maya Ortiz"


def test_new_rooftop_without_onboarding_shows_gathering_not_health_score():
    store_id = uuid4()
    store = _store(
        dealership_id=store_id,
        module_completion_pct=0.0,
        active_new_hires=0,
        avg_onboarding_days=None,
        avg_quiz_score=None,
        dna_completion_pct=None,
        high_risk_dropoffs=0,
    )
    unit = Organization(id=store_id, name="Fresh Rooftop", location_region="TX")
    snap = build_store_snapshots([store], [unit], {})[0]
    assert snap.data_insufficient is True
    assert snap.health_score == 0
    assert snap.health_band == "yellow"


def test_health_delta_zero_without_lms_history():
    assert _health_delta_7d(_store(), [], []) == 0


def test_trend_series_is_empty_without_lms_history():
    """No Hatch enrollments/progress → no fabricated flat line."""
    store = _store()
    series = _build_series([store], {}, 9, yoy=False)
    assert series == []
