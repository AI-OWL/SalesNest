"""Company Information overview module helpers."""

from app.features.company_dna.company_overview_module import (
    _heuristic_intro,
    is_company_overview_module,
)


def test_is_company_overview_module_titles():
    assert is_company_overview_module("Company Information")
    assert is_company_overview_module("Company Information — Overview")
    assert is_company_overview_module("Company Info")
    assert is_company_overview_module("Understanding the company you represent")
    assert not is_company_overview_module("Your Pitch")


def test_heuristic_intro_includes_company_overview_payload():
    payload = _heuristic_intro(
        "Acme Labs", "WEBSITE: https://acme.example\nPRODUCT / OFFER: AI coaching"
    )
    assert payload.get("companyOverview")
    assert len(payload["companyOverview"]["learnItems"]) >= 4
    assert payload["companyOverview"]["certificationCriteria"]
