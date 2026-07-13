"""Training Hub scenario prompts must reach the LiveKit agent intact."""

from training_hub.data.real_estate_scenarios import ALL_SCENARIOS

from app.features.training.voice_persona_bridge import (
    _apply_prospect_identity_from_session_metadata,
    persona_from_predefined_metadata,
    voice_persona_bundle,
)


def test_scenario_practice_keeps_catalog_system_prompt():
    scenario = ALL_SCENARIOS[0]
    meta = {
        "mode": "scenario_practice",
        "scenario_id": scenario.id,
        "scenario_title": scenario.title,
        "call_direction": "outbound",
        "training_case": "cold_call",
        "practice_user_name": "Alex",
    }
    persona = persona_from_predefined_metadata(meta)
    assert persona is not None
    assert scenario.persona_name in (persona.system_prompt or "")
    assert scenario.situation_brief[:40] in (persona.system_prompt or "")

    pv, _, display = voice_persona_bundle(persona)
    assert scenario.persona_name.split()[0] in display
    assert len((pv.get("backstory") or "")) > 200

    out_display = _apply_prospect_identity_from_session_metadata(pv, meta, display)
    assert out_display == display
    assert scenario.persona_name.split()[0] in (pv.get("backstory") or "")
    assert len((pv.get("backstory") or "")) > 200
    assert "practice call" in (pv.get("backstory") or "").lower()
