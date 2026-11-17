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


def test_resolve_livekit_opening_skips_outbound_catalog_line():
    """Outbound must not TTS catalog/assessment opening_line (sales-side monologue risk)."""
    from app.voice.livekit.session_bridge import _resolve_livekit_opening_line

    meta = {
        "mode": "scenario_practice",
        "call_direction": "outbound",
        "opening_line": "Hi — um, I saw this SUV online and want your best price.",
    }
    assert _resolve_livekit_opening_line(None, meta, "outbound") == ""

    meta_in = {**meta, "call_direction": "inbound"}
    assert _resolve_livekit_opening_line(None, meta_in, "inbound") == meta["opening_line"]
    assert (
        _resolve_livekit_opening_line("Short inbound opener.", meta, "outbound")
        == "Short inbound opener."
    )


def test_certification_prompt_forbids_sales_talk_tracks():
    from app.prompts.hatch.render import build_certification_voice_instructions

    text = build_certification_voice_instructions(
        {
            "certificationQuestions": [
                "What are you trying to fix right now?",
                "Leave a 20–30 second voicemail for a VP Sales prospect.",
            ],
            "botBehaviors": ["ask_follow_up_questions"],
        },
        "Lesson digest about discovery.",
    )
    assert "curious buyer" in text.lower() or "ONLY the customer" in text
    assert "never take their role" in text.lower()
    assert "invert" in text.lower()
    assert "voicemail" in text.lower()
