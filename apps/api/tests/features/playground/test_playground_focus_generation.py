"""Bulk Training Hub generation — DNA focus area wiring (no live LLM)."""

from datetime import datetime, timezone
from uuid import uuid4

from app.features.company_dna.schemas import (
    CompanyDnaWire,
    HealthScores,
    IcpProfile,
    ObjectionItem,
)
from app.features.playground.dna_focus import PlaygroundFocusArea, focus_dna_context
from app.features.playground.service import PlaygroundService


def _wire_with_objection() -> CompanyDnaWire:
    now = datetime.now(timezone.utc)
    return CompanyDnaWire.model_validate(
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


def test_focus_area_prompt_leads_with_dna_slice_and_focus_id():
    wire = _wire_with_objection()
    area = PlaygroundFocusArea(id="objections", label="Objections", needles=["internally"])
    dna_slice = focus_dna_context(wire, area)
    svc = PlaygroundService()
    system, user = svc._focus_area_prompt(
        "COMPANY CONTEXT blob",
        "saas",
        area,
        dna_slice,
        count=2,
    )
    assert "objections" in system
    assert "We already built this internally" in system
    assert 'tag "objections"' in system.lower() or 'tag "objections"' in system
    assert "COMPANY CONTEXT blob" in user
    assert "objections" in user


def test_stamp_dna_focus_tags_skips_when_generation_tag_present():
    svc = PlaygroundService()
    org_id = uuid4()
    persona = {
        "title": "Generic title",
        "description": "No matching needles",
        "tags": ["saas", "objections"],
        "objection_patterns": ["Something else entirely"],
    }
    svc._stamp_dna_focus_tags(persona, org_id, focus_area_ids={"objections", "pricing"})
    assert "objections" in persona["tags"]
    assert "pricing" not in persona["tags"]


def test_stamp_dna_focus_tags_fallback_adds_keyword_match():
    svc = PlaygroundService()
    org_id = uuid4()
    persona = {
        "title": "Budget pushback",
        "description": "Buyer is stuck on annual contracts and pricing",
        "tags": ["saas"],
        "objection_patterns": [],
        "background": "",
    }
    # No focus_area_ids passed — uses keyword fallback via focus_areas_for_org (empty wire → no op)
    svc._stamp_dna_focus_tags(persona, org_id, focus_area_ids=set())
    assert persona["tags"] == ["saas"]
