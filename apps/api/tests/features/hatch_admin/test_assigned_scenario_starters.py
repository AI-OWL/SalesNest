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
from app.features.hatch_admin.assigned_scenarios import (
    _persona_payload_from_confirmed,
    build_scenario_starter_pills,
)
from app.features.playground.schemas import PlaygroundConfirmedScenario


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


def test_persona_payload_uses_reviewed_fields_without_regeneration():
    confirmed = PlaygroundConfirmedScenario(
        title="Edited title",
        description="Edited situation summary",
        persona_name="Priya Natarajan",
        persona_disc_type="D",
        opening_line="We are not ready to buy yet.",
        situation_brief="CFO is comparing vendors after a budget cut.",
        objection_patterns=["Too expensive", "Need board approval"],
        user_notes="Push on ROI timeline",
        practice_prompt="Edited title\n\nEdited situation summary",
        system_prompt="You are Priya Natarajan, the CFO buyer.",
        background="Original background",
    )
    payload = _persona_payload_from_confirmed(confirmed, confirmed.user_notes or "", "saas")
    assert payload["name"] == "Priya Natarajan"
    assert payload["disc_type"] == "D"
    assert payload["objection_patterns"] == ["Too expensive", "Need board approval"]
    assert "CFO is comparing vendors" in (payload.get("background") or "")
    assert 'Typical opening: "We are not ready to buy yet."' in (payload.get("background") or "")
    assert "You are Priya Natarajan, the CFO buyer." in payload["system_prompt"]
    assert "Push on ROI timeline" in payload["system_prompt"]
    assert "Scenario the sales rep described" in payload["system_prompt"]


def test_persona_payload_skips_duplicate_scenario_injection():
    notes = "skeptical CFO stalling on signature"
    confirmed = PlaygroundConfirmedScenario(
        title="CFO stall",
        persona_name="Elena Vasquez",
        practice_prompt=notes,
        system_prompt=f"You are Elena Vasquez.\n\n## Scenario the sales rep described (follow closely)\n{notes}",
        user_notes=notes,
    )
    payload = _persona_payload_from_confirmed(confirmed, notes, "saas")
    assert payload["system_prompt"].count("Scenario the sales rep described") == 1
    assert payload["system_prompt"].count(notes) == 1
    assert payload["name"] == "Elena Vasquez"


def test_overused_persona_name_is_replaced():
    from app.features.playground.service import _coerce_custom_persona_payload

    payload = _coerce_custom_persona_payload(
        {
            "name": "Jordan Ellis",
            "gender": "male",
            "system_prompt": "You are Jordan Ellis, a busy buyer.",
        },
        "fleet manager comparing lease rates on three trucks",
        "automobile",
    )
    assert not payload["name"].lower().startswith("jordan")
    assert "Jordan" not in payload["system_prompt"]
    assert "fleet manager comparing lease rates" in payload["system_prompt"]


def test_explicit_user_requested_name_is_kept():
    from app.features.playground.service import _coerce_custom_persona_payload

    payload = _coerce_custom_persona_payload(
        {"name": "Jordan Ellis", "system_prompt": "You are Jordan Ellis."},
        "Practice with Jordan Ellis who is worried about appraisal",
        "real-estate",
    )
    assert payload["name"] == "Jordan Ellis"
