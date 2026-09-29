from datetime import datetime, timezone
from uuid import uuid4

from app.features.company_dna.schemas import (
    CompanyDnaWire,
    CompetitorItem,
    HealthScores,
    IcpProfile,
    ObjectionItem,
)
from app.features.playground.dna_focus import focus_areas_from_wire


def test_focus_areas_come_from_dna_not_generic_hub():
    now = datetime.now(timezone.utc)
    wire = CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "Northstar",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "product_description": "Fleet visibility for logistics teams",
            "icp": IcpProfile(buyer_role="VP of Operations", pain_points=["driver turnover"]),
            "objections": [ObjectionItem(text="We already built this internally")],
            "competitors": [CompetitorItem(name="Samsara")],
            "pricing_context": "Annual contracts, 8 week sales cycle",
        }
    )
    areas = focus_areas_from_wire(wire)
    labels = [a.label.lower() for a in areas]
    assert "vp of operations" in labels
    assert "competitors" in labels
    assert not any("samsara" == lab for lab in labels)
    assert "objections" in labels
    assert all(len(a.label) <= 22 for a in areas)
    assert not any("already built this internally" in a.label.lower() for a in areas)
    obj = next(a for a in areas if a.id == "objections")
    assert any("internally" in n or "built" in n for n in obj.needles)
    comp = next(a for a in areas if a.id == "competitors")
    assert any("samsara" in n for n in comp.needles)
    assert not any(a.id.startswith("saas-") for a in areas)


def test_long_dna_copy_becomes_area_names():
    now = datetime.now(timezone.utc)
    wire = CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "Northstar",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "icp": IcpProfile(
                buyer_role="The economic buyer is usually a VP who owns fleet ops and budget",
                pain_points=[
                    "Switching would take eighteen months of change management across every depot"
                ],
            ),
            "objections": [
                ObjectionItem(
                    text="We already have a vendor and switching would take 18 months of change management"
                )
            ],
        }
    )
    labels = [a.label.lower() for a in focus_areas_from_wire(wire)]
    assert "buyer icp" in labels
    assert "pain points" in labels
    assert "objections" in labels
    assert all("eighteen months" not in lab for lab in labels)
    assert all("switching would" not in lab for lab in labels)


def test_matching_focus_ids_keeps_related_only():
    now = datetime.now(timezone.utc)
    wire = CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "Northstar",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "product_description": "Fleet visibility platform",
            "icp": IcpProfile(buyer_role="VP of Operations"),
            "objections": [ObjectionItem(text="We already built this internally")],
            "competitors": [CompetitorItem(name="Samsara")],
            "pricing_context": "Annual contracts",
        }
    )
    areas = focus_areas_from_wire(wire)
    from app.features.playground.dna_focus import matching_focus_ids

    obj_ids = matching_focus_ids(
        "They already built an internal tool",
        "Prospect says they built this internally and will not switch",
        ["saas"],
        "",
        areas,
    )
    assert "objections" in obj_ids
    price_ids = matching_focus_ids(
        "Budget freeze after the demo",
        "Buyer wants a discount and is stuck on pricing",
        ["pricing"],
        "",
        areas,
    )
    assert "pricing" in price_ids
    unrelated = matching_focus_ids(
        "Quiet morning standup",
        "Generic check-in with no commercial context",
        ["archetype"],
        "",
        areas,
    )
    assert unrelated == []


def test_focus_dna_context_objections_includes_real_objection_text():
    now = datetime.now(timezone.utc)
    wire = CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "Northstar",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "icp": IcpProfile(buyer_role="VP of Operations"),
            "objections": [ObjectionItem(text="We already built this internally")],
        }
    )
    areas = focus_areas_from_wire(wire)
    obj_area = next(a for a in areas if a.id == "objections")
    from app.features.playground.dna_focus import focus_dna_context

    ctx = focus_dna_context(wire, obj_area)
    assert "We already built this internally" in ctx
    assert "KNOWN OBJECTIONS" in ctx


def test_focus_dna_context_pricing_includes_pricing_context():
    now = datetime.now(timezone.utc)
    wire = CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "Northstar",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "pricing_context": "Annual contracts, 8 week sales cycle",
            "deal_size_avg": 48000,
        }
    )
    from app.features.playground.dna_focus import focus_areas_from_wire, focus_dna_context

    areas = focus_areas_from_wire(wire)
    price_area = next(a for a in areas if a.id == "pricing")
    ctx = focus_dna_context(wire, price_area)
    assert "Annual contracts" in ctx
    assert "48000" in ctx


def test_policies_and_company_sections_come_from_playbook():
    now = datetime.now(timezone.utc)
    wire = CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "Northstar",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "pricing_context": "Annual contracts",
            "company_playbook": "Discount policy requires manager approval above 10 percent.",
        }
    )
    areas = focus_areas_from_wire(wire)
    ids = [a.id for a in areas]
    assert "pricing" in ids
    assert "policies" in ids
    assert "company" in ids


def test_distribute_persona_counts_splits_twelve_evenly():
    from app.features.playground.dna_focus import distribute_persona_counts

    assert distribute_persona_counts(12, 4) == [3, 3, 3, 3]
    assert sum(distribute_persona_counts(12, 5)) == 12
    assert distribute_persona_counts(12, 5) == [3, 3, 2, 2, 2]
    assert distribute_persona_counts(12, 0) == [12]
