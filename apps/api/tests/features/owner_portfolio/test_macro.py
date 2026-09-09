from uuid import uuid4

from app.features.owner_portfolio.aggregates import _risk, build_macro
from app.features.owner_portfolio.schemas import StoreRowOut


def test_risk_bands():
    assert _risk(0) == "Low"
    assert _risk(2) == "Medium"
    assert _risk(5) == "High"


def test_macro_averages_by_brand():
    kia = uuid4()
    nissan = uuid4()
    stores = [
        StoreRowOut(
            dealership_id=kia,
            dealership_name="Kia of Austin",
            brand="Kia",
            active_new_hires=12,
            avg_onboarding_days=6.2,
            module_completion_pct=94,
            avg_quiz_score=91,
            high_risk_dropoffs=1,
            risk="Low",
        ),
        StoreRowOut(
            dealership_id=uuid4(),
            dealership_name="Kia of North",
            brand="Kia",
            active_new_hires=8,
            avg_onboarding_days=14.5,
            module_completion_pct=62,
            avg_quiz_score=78,
            high_risk_dropoffs=5,
            risk="High",
        ),
        StoreRowOut(
            dealership_id=nissan,
            dealership_name="Nissan Central",
            brand="Nissan",
            active_new_hires=15,
            avg_onboarding_days=8.1,
            module_completion_pct=88,
            avg_quiz_score=85,
            high_risk_dropoffs=2,
            risk="Medium",
        ),
    ]
    macro = build_macro(stores)
    assert macro.active_onboardees == 35
    assert macro.onboarding_velocity_by_brand["Kia"] == 10.3
    assert macro.onboarding_velocity_by_brand["Nissan"] == 8.1
    assert macro.network_compliance_pct == 81.3
