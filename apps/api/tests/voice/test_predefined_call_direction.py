"""Predefined scenario call direction — opening TTS and prompt framing."""

from app.features.training.voice_persona_bridge import resolve_scenario_opening_line_override
from app.voice.training_call_direction import call_direction_system_prompt_suffix


def test_opening_override_only_for_inbound():
    base = {
        "mode": "scenario_practice",
        "opening_line": "Hi, I saw your listing online.",
    }
    assert resolve_scenario_opening_line_override({**base, "call_direction": "inbound"}) == (
        "Hi, I saw your listing online."
    )
    assert resolve_scenario_opening_line_override({**base, "call_direction": "outbound"}) is None


def test_opening_override_skips_long_inbound_line():
    meta = {
        "mode": "scenario_practice",
        "call_direction": "inbound",
        "opening_line": "x" * 200,
    }
    assert resolve_scenario_opening_line_override(meta) is None


def test_outbound_suffix_persona_is_callee():
    suffix = call_direction_system_prompt_suffix("outbound")
    assert "called YOU" in suffix
    assert "listen to their opener" in suffix.lower()


def test_inbound_suffix_persona_is_caller():
    suffix = call_direction_system_prompt_suffix("inbound")
    assert "YOU placed this call" in suffix
    assert "human trainee" in suffix
