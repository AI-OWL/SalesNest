"""Tests for Company Information injection into Training Hub voice practice."""

from app.features.company_dna.voice_dna_context import (
    company_dna_row_to_voice_dict,
    stamp_voice_dna_metadata,
)
from app.features.sector.sector_registry import get_sector_context_injection


class _FakeDna:
    company_name = "Acme Motors"
    industry = "Automobile"
    icp_description = "Local buyers"
    sales_methodology = "Consultative"
    product_description = "New and used vehicles"
    pricing_context = "Competitive financing"
    value_propositions = ["5-star service", "Lifetime warranty"]
    objections_profile = [{"text": "Payment too high", "frequency": "common"}]
    competitors_profile = [
        {
            "name": "Rival Auto",
            "positioning": "Low price leader",
            "our_differentiator": "Better service",
        }
    ]
    icp_profile = {"pain_points": ["High monthly payment", "Trade-in value"]}
    ai_generated_objections = []
    deal_size_avg = 32000
    sales_cycle_days = 14


def test_company_dna_row_to_voice_dict_includes_rich_fields():
    d = company_dna_row_to_voice_dict(_FakeDna())
    assert d["company_name"] == "Acme Motors"
    assert "Payment too high" in d["objections"]
    assert any("Rival Auto" in c for c in d["competitors"])
    assert "High monthly payment" in d["pain_points"]


def test_sector_injection_includes_product_and_objections():
    d = company_dna_row_to_voice_dict(_FakeDna())
    block = get_sector_context_injection("automobile", d)
    assert "Acme Motors" in block
    assert "NOT yours" in block or "NOT your" in block
    assert "objections they typically hear" in block
    assert "Payment too high" in block
    assert "New and used vehicles" in block


def test_stamp_voice_dna_metadata_sets_digest_flag():
    meta = stamp_voice_dna_metadata({}, None)
    assert "dna_context_digest" not in meta

    # org_id None path — no crash
    meta2 = stamp_voice_dna_metadata({"mode": "playground"}, None, focus_area_id="objections")
    assert meta2.get("dna_focus_id") == "objections"
