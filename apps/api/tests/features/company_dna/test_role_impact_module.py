"""Module 2 — Your Role and Impact helpers."""

import pytest

from app.features.company_dna.role_impact_module import (
    build_role_impact_intro_payload,
    is_role_impact_module,
)


def test_is_role_impact_module():
    assert is_role_impact_module("Your Role and Impact")
    assert is_role_impact_module("your role & impact")
    assert not is_role_impact_module("Company Information")


@pytest.mark.asyncio
async def test_build_role_impact_intro_heuristic(monkeypatch):
    monkeypatch.setattr(
        "app.features.company_dna.role_impact_module.settings.OPENAI_API_KEY",
        "",
    )
    monkeypatch.setattr(
        "app.features.company_dna.role_impact_module.build_full_generation_context",
        lambda _oid: "COMPANY: Acme\nPRODUCT: Training platform",
    )
    payload = await build_role_impact_intro_payload(
        __import__("uuid").uuid4(),
        company_name="Acme",
    )
    assert payload["companyOverview"]["learnItems"]
    assert payload["companyOverview"]["certificationCriteria"]
    assert "Your Role" in payload["title"]
