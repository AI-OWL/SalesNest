"""Starter pills are built from org DNA, not a hardcoded frontend list."""

from datetime import datetime, timezone
from uuid import uuid4

from app.features.company_dna.schemas import (
    CompanyDnaWire,
    CompetitorItem,
    HealthScores,
    IcpProfile,
    ObjectionItem,
)
from app.features.hatch_admin.assigned_scenarios import build_scenario_starter_pills


def _wire(**kwargs) -> CompanyDnaWire:
    now = datetime.now(timezone.utc)
    base = dict(
        id=uuid4(),
        workspace_id=uuid4(),
        company_name="Acme Freight",
        last_updated_at=now,
        created_at=now,
        health_scores=HealthScores(),
        icp=IcpProfile(),
    )
    base.update(kwargs)
    return CompanyDnaWire.model_validate(base)


def test_starters_from_objections_and_pains():
    wire = _wire(
        icp=IcpProfile(
            buyer_role="CFO",
            pain_points=["budget freeze", "integration risk"],
        ),
        objections=[ObjectionItem(text="We already have a vendor")],
        competitors=[CompetitorItem(name="RivalCo")],
        product_description="Fleet visibility platform",
    )
    pills = build_scenario_starter_pills(wire, existing_titles=["Legal stall"])
    assert any("We already have a vendor" in p for p in pills)
    assert any("budget freeze" in p for p in pills)
    assert any("RivalCo" in p for p in pills)
    assert any("Legal stall" in p for p in pills)
    assert len(pills) <= 6


def test_empty_dna_uses_existing_titles_only():
    pills = build_scenario_starter_pills(_wire(), existing_titles=["Quiet champion"])
    assert pills == ["Quiet champion"]


def test_empty_returns_nothing():
    assert build_scenario_starter_pills(_wire(), existing_titles=[]) == []
