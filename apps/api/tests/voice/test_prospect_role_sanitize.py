"""Prospect-role sanitizer: voice bot stays customer/prospect, never sales-side."""

from __future__ import annotations

from dataclasses import replace

import pytest
from hatch.company_dna.lesson_generator import _heuristic_assessment as company_dna_assessment
from hatch.icp_understanding.lesson_generator import _heuristic_assessment as icp_assessment
from hatch.new_hire_bundles.shared import standard_assessment
from hatch.pitch.lesson_generator import _heuristic_assessment as pitch_assessment
from hatch.role_impact.lesson_generator import _heuristic_assessment as role_impact_assessment
from training_hub.data.real_estate_scenarios import ALL_SCENARIOS
from training_hub.services.scenario_prompt_builder import ScenarioSystemPromptBuilder

from app.features.training.voice_persona_bridge import (
    _apply_prospect_identity_from_session_metadata,
)
from app.prompts.loader import render_prompt
from app.voice.persona.prospect_role import DEFAULT_PROSPECT_ROLE, sanitize_prospect_role

_SALES_SIDE_TITLES = [
    "Sales manager",
    "regional sales manager",
    "Director of Sales",
    "VP of Sales",
    "vp OF sales",
    "VP Sales",
    "VP of Sales · Acme",
    "Head of Sales",
    "sales rep",
    "Sales Representative",
    "Account Executive",
    "AE",
    "SDR",
    "BDR",
    "Account Manager",
    "Sales Engineer",
    "sales consultant",
    "Sales Lead",
    "Chief Revenue Officer",
    "CRO",
    "Internet Sales Manager",
    "F&I Manager",
    "F & I manager",
]

_GOOD_TITLES = [
    "Curious buyer",
    "Fleet manager",
    "Director of Revenue Operations · Northwind",
    "Prospective customer",
    "Business decision-maker",
    "Buyer",
]

_ORGS = ("Acme SaaS", "Northwind Logistics", "Helix Auto")

_SALES_SIDE_NEEDLES = (
    "sales manager",
    "director of sales",
    "vp of sales",
    "vp sales",
    "head of sales",
    "sales rep",
    "account executive",
    "account manager",
    "sales engineer",
    "sales consultant",
    "sales lead",
    "chief revenue officer",
    "internet sales manager",
    "f&i manager",
)


def _identity_line(backstory: str) -> str:
    return (backstory or "").split("\n", 1)[0]


def _assert_no_sales_side_role(role_or_identity: str) -> None:
    """Assert a role/identity line is not a sales-side title (not full prompt prose)."""
    lower = (role_or_identity or "").lower()
    assert "none" not in lower.split(), f"literal None leaked into role: {role_or_identity!r}"
    for needle in _SALES_SIDE_NEEDLES:
        assert needle not in lower, f"sales-side title leaked: {needle!r} in {role_or_identity!r}"


@pytest.mark.parametrize("title", _SALES_SIDE_TITLES)
def test_sanitize_rewrites_sales_side_titles(title: str):
    assert sanitize_prospect_role(title) == DEFAULT_PROSPECT_ROLE


def test_regional_sales_manager_caught_by_sales_managers_pattern():
    """Word-boundary \\bsales\\s+managers?\\b must match 'regional sales manager'."""
    assert sanitize_prospect_role("regional sales manager") == DEFAULT_PROSPECT_ROLE
    assert sanitize_prospect_role("Regional Sales Managers") == DEFAULT_PROSPECT_ROLE


@pytest.mark.parametrize("title", _GOOD_TITLES)
def test_sanitize_passes_buyer_titles(title: str):
    assert sanitize_prospect_role(title) == title


def test_sanitize_none_and_empty():
    assert sanitize_prospect_role(None) == ""
    assert sanitize_prospect_role("") == ""
    assert sanitize_prospect_role("   ") == ""


def test_sanitize_mixed_case_vp_of_sales():
    assert sanitize_prospect_role("vp OF sales") == DEFAULT_PROSPECT_ROLE


def test_apply_prospect_identity_sanitizes_role_into_backstory():
    persona_voice = {"name": "Alex", "role": "Assistant", "backstory": "old"}
    meta = {
        "mode": "hatch_module_assessment",
        "prospect_name": "Taylor Reed",
        "prospect_role": "VP of Sales · Acme SaaS",
        "scenario_title": "Role certification",
        "module_title": "Your Role and Impact",
    }
    display = _apply_prospect_identity_from_session_metadata(
        persona_voice, meta, "Taylor Reed"
    )
    assert display == "Taylor Reed"
    assert persona_voice["role"] == DEFAULT_PROSPECT_ROLE
    backstory = persona_voice["backstory"]
    identity = _identity_line(backstory)
    assert DEFAULT_PROSPECT_ROLE in identity
    assert "VP of Sales" not in identity
    assert "Acme SaaS" not in identity  # whole-string replacement drops org suffix
    _assert_no_sales_side_role(persona_voice["role"])
    _assert_no_sales_side_role(identity)
    assert "None" not in backstory


def test_apply_prospect_identity_empty_role_omits_none_literal():
    persona_voice = {"name": "Alex", "role": "Assistant", "backstory": "old"}
    meta = {
        "mode": "hatch_module_assessment",
        "prospect_name": "Jordan",
        "prospect_role": "",
        "scenario_title": "Assessment",
        "module_title": "Module",
    }
    _apply_prospect_identity_from_session_metadata(persona_voice, meta, "Jordan")
    backstory = persona_voice["backstory"]
    assert "None" not in backstory
    assert backstory.startswith("You are Jordan.")


@pytest.mark.parametrize("org", _ORGS)
@pytest.mark.parametrize(
    "module_key,payload_fn",
    [
        ("role_impact", lambda org: role_impact_assessment(org)),
        ("icp", lambda org: icp_assessment(org)),
        ("pitch", lambda org: pitch_assessment(org)),
        ("company_dna", lambda org: company_dna_assessment(org)),
        (
            "standard_assessment",
            lambda org: standard_assessment(
                f"Discovery — {org}",
                "Live discovery simulation for the buyer.",
                ["Ask open questions"],
                ["What are you trying to fix?"],
            ),
        ),
    ],
)
def test_module_assessment_roles_clean_across_orgs(org, module_key, payload_fn):
    payload = payload_fn(org)
    raw_role = payload.get("prospectRole")
    role_line = sanitize_prospect_role(str(raw_role or ""))
    backstory = render_prompt(
        "voice/prospect_backstory.j2",
        {
            "name": str(payload.get("prospectName") or "Prospect"),
            "role_line": role_line,
            "scenario_title": str(payload.get("scenarioTitle") or ""),
            "module_title": str(payload.get("moduleTitle") or ""),
        },
    )
    identity = _identity_line(backstory)
    _assert_no_sales_side_role(role_line)
    _assert_no_sales_side_role(identity)
    assert "None" not in backstory
    brief = str(payload.get("scenarioBrief") or "").lower()
    assert "you are certifying" not in brief
    assert "coach " not in brief


def test_mentor_empty_role_falls_back_to_default():
    """L1277 mentor path: blank prospectRole → DEFAULT so 'Prospect: name ()' never renders."""
    role = sanitize_prospect_role("") or DEFAULT_PROSPECT_ROLE
    assert role == DEFAULT_PROSPECT_ROLE
    scenario_bits = f"Prospect: Taylor ({role})"
    assert "()" not in scenario_bits
    assert DEFAULT_PROSPECT_ROLE in scenario_bits


def test_scenario_prompt_builder_sanitizes_sales_side_persona_role():
    base = ALL_SCENARIOS[0]
    tainted = replace(base, persona_role="Sales manager")
    prompt = ScenarioSystemPromptBuilder().build(tainted, user_name="Alex")
    assert DEFAULT_PROSPECT_ROLE in prompt
    assert "YOUR ROLE (you stay in this role the entire call): Sales manager" not in prompt
    role_line = prompt.split("YOUR ROLE (you stay in this role the entire call):", 1)[1].split(
        "\n", 1
    )[0]
    _assert_no_sales_side_role(role_line)


def test_scenario_prompt_builder_none_persona_role_uses_default():
    base = ALL_SCENARIOS[0]
    empty = replace(base, persona_role=None)  # type: ignore[arg-type]
    prompt = ScenarioSystemPromptBuilder().build(empty, user_name="Alex")
    assert f"YOUR ROLE (you stay in this role the entire call): {DEFAULT_PROSPECT_ROLE}" in prompt
    assert "None" not in prompt