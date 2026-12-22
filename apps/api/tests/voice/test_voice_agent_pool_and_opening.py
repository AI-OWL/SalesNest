"""Tests for voice-agent per-call voice rotation, catalog sync, and full_call vs direct_scenario openings."""

from __future__ import annotations

import json
import sys
from pathlib import Path

_VOICE_AGENT_ROOT = Path(__file__).resolve().parents[3] / "voice-agent"
if str(_VOICE_AGENT_ROOT) not in sys.path:
    sys.path.insert(0, str(_VOICE_AGENT_ROOT))

from salesnest_agent.voice_pool import (  # noqa: E402
    VOICES,
    assign_voice,
    get_voice_catalog,
    reset_recent_voices,
)


def test_voice_pool_has_zero_robotic_or_theatrical_voices():
    assert len(VOICES) >= 40
    for v in VOICES:
        assert "deepgram" not in v.model.lower()
        assert "aura" not in v.model.lower()
        assert v.voice.lower() not in {"hades", "mortimer", "rupert", "hamish", "vinny", "dominus"}
        assert v.gender in ("male", "female")
        assert v.style in ("warm", "neutral", "calm", "assertive", "analytical")


def test_voice_pool_rotates_away_from_recent_user_voices_and_matches_gender_style():
    reset_recent_voices()
    v1 = assign_voice(
        "sess-1",
        "female",
        customer_personality="aggressive",
        customer_mood="annoyed",
        voice_seed="seed-a",
    )
    assert v1.gender == "female"
    assert v1.style == "assertive"

    # Next call for same user passes v1.voice in recent_voice_ids — must pick a different voice.
    reset_recent_voices()
    v2 = assign_voice(
        "sess-2",
        "female",
        customer_personality="aggressive",
        customer_mood="annoyed",
        voice_seed="seed-a",  # even with identical seed, must avoid recent_voice_ids!
        recent_voice_ids=[v1.voice],
    )
    assert v2.gender == "female"
    assert v2.voice != v1.voice


def test_voice_pool_gender_and_personality_buckets():
    reset_recent_voices()
    v_male_kind = assign_voice("s-mk", "male", customer_personality="kind")
    assert v_male_kind.gender == "male"
    assert v_male_kind.style == "warm"

    v_female_analytical = assign_voice("s-fa", "female", customer_personality="analytical")
    assert v_female_analytical.gender == "female"
    assert v_female_analytical.style == "analytical"

    v_male_introvert = assign_voice("s-mi", "male", customer_personality="introvert")
    assert v_male_introvert.gender == "male"
    assert v_male_introvert.style == "calm"


def test_voice_pool_external_catalog_filters_rejected_and_falls_back(tmp_path, monkeypatch):
    reset_recent_voices()
    catalog_file = tmp_path / "voices.json"
    catalog_file.write_text(
        json.dumps(
            [
                {
                    "model": "cartesia/sonic-3.6",
                    "voice": "custom-verified-001",
                    "gender": "female",
                    "style": "warm",
                    "label": "cartesia-verified-1",
                },
                {
                    "model": "deepgram/aura-2",
                    "voice": "asteria",
                    "gender": "female",
                    "style": "warm",
                    "label": "aura-asteria",
                },
                {
                    "model": "inworld/inworld-tts-2",
                    "voice": "Hades",
                    "gender": "male",
                    "style": "assertive",
                    "label": "inworld-Hades",
                },
            ]
        ),
        encoding="utf-8",
    )
    monkeypatch.setenv("VOICE_POOL_CATALOG_PATH", str(catalog_file))
    catalog = get_voice_catalog()
    keys = {v.key for v in catalog}
    assert "cartesia/sonic-3.6:custom-verified-001" in keys
    assert "deepgram/aura-2:asteria" not in keys
    assert "inworld/inworld-tts-2:Hades" not in keys

    # Missing file falls back cleanly to static pool.
    reset_recent_voices()
    monkeypatch.setenv("VOICE_POOL_CATALOG_PATH", str(tmp_path / "does-not-exist.json"))
    assert get_voice_catalog() == VOICES
    reset_recent_voices()


def test_opening_instructions_full_call_vs_direct_scenario():
    from salesnest_agent.opening_rules import build_greeting_instructions

    direct = build_greeting_instructions(
        {
            "call_scope": "direct_scenario",
            "call_direction": "outbound",
            "customer_mood": "annoyed",
            "customer_personality": "aggressive",
            "difficulty": "hardcore",
            "situation": "driving",
        }
    )
    assert "DIRECT SCENARIO" in direct
    assert "skip all pleasantries" in direct
    assert "annoyed" in direct
    assert "driving" in direct

    full_out = build_greeting_instructions(
        {
            "call_scope": "full_call",
            "call_direction": "outbound",
            "customer_mood": "rushed",
            "customer_personality": "time_pressed",
            "situation": "airport",
        }
    )
    assert "answered the phone after ringing" in full_out
    assert "airport" in full_out
    assert "wait for them to open" in full_out

    full_in = build_greeting_instructions(
        {
            "call_scope": "full_call",
            "call_direction": "inbound",
            "customer_mood": "curious",
            "customer_personality": "kind",
            "situation": "at_home",
        }
    )
    assert "placed this call or walked in" in full_in
    assert "ask how they can help" in full_in
    assert "curious" in full_in
