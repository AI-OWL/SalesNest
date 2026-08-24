"""Kia pilot hidden-vehicle buyer profile — catalog, assembler, prompt, org gate."""

from __future__ import annotations

import random
from collections import Counter
from dataclasses import replace
from uuid import UUID

import pytest
from training_hub.data.automobile_scenarios import AUTOMOBILE_SCENARIOS
from training_hub.data.kia_vehicle_catalog import (
    KIA_VEHICLE_CATALOG,
    catalog_entry_for_display_name,
)
from training_hub.data.real_estate_scenarios import ALL_SCENARIOS
from training_hub.kia_hidden_buyer import (
    HIDDEN_BUYER_PROMPT_MARKER,
    assemble_kia_hidden_buyer_profile,
    is_kia_hidden_vehicle_pilot,
    maybe_stamp_hidden_buyer_profile,
    profile_from_metadata,
    render_hidden_buyer_prompt_block,
)
from training_hub.models.scenario import Industry
from training_hub.scenario_voice_start import session_metadata_from_predefined
from training_hub.services.scenario_prompt_builder import ScenarioSystemPromptBuilder

from app.core.config import settings
from app.features.training.voice_persona_bridge import persona_from_predefined_metadata
from app.prompts.voice.compose import compose_training_system_prompt
from app.voice.persona.prospect_role import DEFAULT_PROSPECT_ROLE, sanitize_prospect_role

COUGHLIN_ORG = UUID("e6ca9678-857d-4c06-9255-639197d64d55")
OTHER_ORG = UUID("11111111-1111-1111-1111-111111111111")


def test_catalog_has_thirteen_models_and_powertrain_maps():
    assert len(KIA_VEHICLE_CATALOG) == 13
    sportage = next(e for e in KIA_VEHICLE_CATALOG if e["model"] == "Sportage")
    assert set(sportage["powertrains"]) == {"Gas", "Hybrid", "Plug-in Hybrid"}
    sorento = next(e for e in KIA_VEHICLE_CATALOG if e["model"] == "Sorento")
    assert set(sorento["powertrains"]) == {"Gas", "Hybrid", "Plug-in Hybrid"}
    carnival = next(e for e in KIA_VEHICLE_CATALOG if e["model"] == "Carnival")
    assert set(carnival["powertrains"]) == {"Gas", "Hybrid"}
    telluride = next(e for e in KIA_VEHICLE_CATALOG if e["model"] == "Telluride")
    assert set(telluride["powertrains"]) == {"Gas", "Hybrid"}
    niro_h = next(e for e in KIA_VEHICLE_CATALOG if e["model"] == "Niro Hybrid")
    assert niro_h["powertrains"] == ["Hybrid"]


def test_assemble_distribution_not_degenerate_sportage():
    counts: Counter[str] = Counter()
    for i in range(390):  # 30×13
        profile = assemble_kia_hidden_buyer_profile(rng=random.Random(i))
        counts[profile["vehicle"]] += 1
        assert profile["must_not_reveal_vehicle_immediately"] is True
        entry = catalog_entry_for_display_name(profile["vehicle"])
        assert entry is not None
        assert profile["powertrain"] in entry["powertrains"]

    assert len(counts) == 13
    sportage_rate = counts["Kia Sportage"] / sum(counts.values())
    assert 0.02 < sportage_rate < 0.25  # ~1/13 ≈ 0.077; not ~1.0


def test_powertrain_only_from_model_variants():
    for i in range(100):
        profile = assemble_kia_hidden_buyer_profile(rng=random.Random(1000 + i))
        entry = catalog_entry_for_display_name(profile["vehicle"])
        assert entry is not None
        assert profile["powertrain"] in entry["powertrains"]
        # Never invent a powertrain outside the row's list
        if entry["model"] == "K4":
            assert profile["powertrain"] == "Gas"
        if entry["model"] == "EV9":
            assert profile["powertrain"] == "EV"


def test_hide_vehicle_rule_in_rendered_builder_prompt():
    scenario = AUTOMOBILE_SCENARIOS[0]
    profile = assemble_kia_hidden_buyer_profile(rng=random.Random(7))
    prompt = ScenarioSystemPromptBuilder().build(
        scenario,
        user_name="Alex",
        hidden_buyer_profile=profile,
    )
    assert HIDDEN_BUYER_PROMPT_MARKER in prompt
    assert "must_not_reveal_vehicle_immediately" in prompt
    assert "Never name the vehicle" in prompt or "Never open with a model" in prompt
    assert "do NOT default to Sportage" in prompt
    assert profile["primary_need"] in prompt
    # Opening block must not force naming the vehicle as the first spoken dump of model
    assert "HARD RULES — HIDDEN VEHICLE" in prompt


def test_non_allowlisted_org_gets_zero_behavior_change():
    meta = {"mode": "scenario_practice", "scenario_id": "x"}
    out = maybe_stamp_hidden_buyer_profile(
        meta, OTHER_ORG, is_automobile=True, rng=random.Random(1)
    )
    assert "hidden_buyer_profile" not in out
    assert is_kia_hidden_vehicle_pilot(OTHER_ORG) is False

    scenario = AUTOMOBILE_SCENARIOS[0]
    prompt = ScenarioSystemPromptBuilder().build(scenario, user_name="Alex")
    assert HIDDEN_BUYER_PROMPT_MARKER not in prompt


def test_pilot_org_stamps_profile_once_no_reroll():
    assert is_kia_hidden_vehicle_pilot(COUGHLIN_ORG) is True
    assert str(COUGHLIN_ORG) in (settings.KIA_HIDDEN_VEHICLE_PILOT_ORG_IDS or "")

    meta: dict = {"mode": "playground"}
    stamped = maybe_stamp_hidden_buyer_profile(
        meta, COUGHLIN_ORG, is_automobile=True, rng=random.Random(42)
    )
    first = stamped["hidden_buyer_profile"]
    again = maybe_stamp_hidden_buyer_profile(
        stamped, COUGHLIN_ORG, is_automobile=True, rng=random.Random(99)
    )
    assert again["hidden_buyer_profile"] == first


def test_reconnect_reads_stored_profile_predefined():
    scenario = AUTOMOBILE_SCENARIOS[0]
    profile = assemble_kia_hidden_buyer_profile(rng=random.Random(3))
    meta = session_metadata_from_predefined(
        scenario, call_direction="outbound", training_case="typical", user_name="Alex"
    )
    meta["hidden_buyer_profile"] = profile
    persona = persona_from_predefined_metadata(meta)
    assert persona is not None
    assert HIDDEN_BUYER_PROMPT_MARKER in (persona.system_prompt or "")
    assert profile["vehicle"] in (persona.system_prompt or "")
    # Same stored profile → same vehicle in prompt (no re-roll)
    persona2 = persona_from_predefined_metadata(meta)
    assert profile["vehicle"] in (persona2.system_prompt or "")


def test_compose_injects_hidden_profile_for_playground_ai_path():
    profile = assemble_kia_hidden_buyer_profile(rng=random.Random(11))
    meta = {
        "mode": "playground",
        "hidden_buyer_profile": profile,
    }
    out = compose_training_system_prompt("You are a shopper.", meta)
    assert HIDDEN_BUYER_PROMPT_MARKER in out
    assert profile["primary_need"] in out
    # No duplicate when already in base
    already = render_hidden_buyer_prompt_block(profile)
    out2 = compose_training_system_prompt(f"You are a shopper.\n\n{already}", meta)
    assert out2.count(HIDDEN_BUYER_PROMPT_MARKER) == 1


def test_non_automobile_pilot_org_does_not_stamp():
    meta = maybe_stamp_hidden_buyer_profile(
        {}, COUGHLIN_ORG, is_automobile=False, rng=random.Random(1)
    )
    assert "hidden_buyer_profile" not in meta


def test_prospect_role_sanitizer_unaffected_with_hidden_profile():
    base = ALL_SCENARIOS[0]
    if base.industry != Industry.AUTOMOBILE:
        base = AUTOMOBILE_SCENARIOS[0]
    tainted = replace(base, persona_role="Sales manager")
    profile = assemble_kia_hidden_buyer_profile(rng=random.Random(5))
    prompt = ScenarioSystemPromptBuilder().build(
        tainted, user_name="Alex", hidden_buyer_profile=profile
    )
    assert DEFAULT_PROSPECT_ROLE in prompt
    assert "YOUR ROLE (you stay in this role the entire call): Sales manager" not in prompt
    assert sanitize_prospect_role("Sales manager") == DEFAULT_PROSPECT_ROLE


def test_profile_from_metadata_helper():
    assert profile_from_metadata(None) is None
    assert profile_from_metadata({}) is None
    assert profile_from_metadata({"hidden_buyer_profile": {"vehicle": "Kia K4"}})["vehicle"] == (
        "Kia K4"
    )


@pytest.mark.asyncio
async def test_start_predefined_resolves_org_when_omitted_and_stamps_for_coughlin(
    monkeypatch,
):
    """Legacy Training Hub start-session omitted organization_id — must still stamp."""
    captured: dict = {}

    class _FakeCreated:
        id = UUID("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee")

    class _FakeEngine:
        def __init__(self, token: str = ""):
            pass

        async def create_session(self, payload):
            captured["metadata"] = dict(payload.metadata or {})
            return _FakeCreated()

    monkeypatch.setattr(
        "training_hub.scenario_voice_start.TrainingEngine",
        _FakeEngine,
    )
    monkeypatch.setattr(
        "app.features.company_dna.voice_dna_context.organization_id_for_user",
        lambda _uid: COUGHLIN_ORG,
    )
    monkeypatch.setattr(
        "app.features.company_dna.voice_dna_context.stamp_voice_dna_metadata",
        lambda meta, org_id, **kwargs: dict(meta),
    )

    from training_hub.scenario_voice_start import start_predefined_scenario_session

    sid, _ = await start_predefined_scenario_session(
        user_id=UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
        token="tok",
        scenario_id=AUTOMOBILE_SCENARIOS[0].id,
        user_display_name="Alex",
        call_direction="outbound",
        training_case="typical",
        organization_id=None,  # legacy path
    )
    assert sid
    profile = captured["metadata"].get("hidden_buyer_profile")
    assert isinstance(profile, dict)
    assert profile.get("must_not_reveal_vehicle_immediately") is True
    assert catalog_entry_for_display_name(profile["vehicle"]) is not None


@pytest.mark.asyncio
async def test_start_predefined_non_pilot_org_no_stamp(monkeypatch):
    captured: dict = {}

    class _FakeCreated:
        id = UUID("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee")

    class _FakeEngine:
        def __init__(self, token: str = ""):
            pass

        async def create_session(self, payload):
            captured["metadata"] = dict(payload.metadata or {})
            return _FakeCreated()

    monkeypatch.setattr(
        "training_hub.scenario_voice_start.TrainingEngine",
        _FakeEngine,
    )
    monkeypatch.setattr(
        "app.features.company_dna.voice_dna_context.stamp_voice_dna_metadata",
        lambda meta, org_id, **kwargs: dict(meta),
    )

    from training_hub.scenario_voice_start import start_predefined_scenario_session

    await start_predefined_scenario_session(
        user_id=UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
        token="tok",
        scenario_id=AUTOMOBILE_SCENARIOS[0].id,
        user_display_name="Alex",
        call_direction="outbound",
        training_case="typical",
        organization_id=OTHER_ORG,
    )
    assert "hidden_buyer_profile" not in captured["metadata"]
