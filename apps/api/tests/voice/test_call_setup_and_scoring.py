"""Tests for deterministic CallSetupConfig, setup_hash, prompt compiler, and strict objection scoring."""

from __future__ import annotations

import pytest

from app.ai.transcript_analyzer import _finalize_transcript_analysis
from app.features.playground.schemas import PlaygroundStartRequest
from app.features.scoring.engine import ScoringEngine
from app.features.scoring.normalization import (
    compute_weighted_overall,
    normalize_objections,
    objection_handling_from_details,
)
from app.voice.ambient_setting import resolve_ambient_setting
from app.voice.call_setup import (
    CallSetupConfig,
    build_call_setup_config,
    compile_call_setup_prompt,
    default_ambient_layers,
    personality_voice_style,
)


def test_call_setup_config_roundtrip_and_deterministic_hash():
    payload = {
        "scenario_id": "cold-call-saas-01",
        "difficulty": "hardcore",
        "customer_personality": "aggressive",
        "customer_gender": "female",
        "customer_mood": "annoyed",
        "situation": "driving",
        "call_scope": "direct_scenario",
        "call_direction": "outbound",
        "ambient_enabled": True,
        "ambient_layers": ["road_hum", "turn_signal"],
        "ringtone_enabled": True,
    }
    req = PlaygroundStartRequest(scenario_id="cold-call-saas-01", call_setup=payload)
    assert req.call_setup is not None
    assert req.call_setup.difficulty == "hardcore"
    assert req.call_setup.customer_personality == "aggressive"
    assert req.call_setup.customer_mood == "annoyed"
    assert req.call_setup.situation == "driving"
    assert req.call_setup.call_scope == "direct_scenario"

    cfg_a = build_call_setup_config({"call_setup": req.call_setup.model_dump()}, strict=True)
    cfg_b = build_call_setup_config({"call_setup": payload}, strict=True)
    assert cfg_a.setup_hash() == cfg_b.setup_hash()
    assert len(cfg_a.setup_hash()) == 16

    # Changing any single field changes setup_hash deterministically.
    modified = dict(payload, customer_mood="calm")
    cfg_c = build_call_setup_config({"call_setup": modified}, strict=True)
    assert cfg_c.setup_hash() != cfg_a.setup_hash()

    prompt = compile_call_setup_prompt(cfg_a)
    assert cfg_a.setup_hash() in prompt
    assert "HARDCORE" in prompt
    assert "AGGRESSIVE" in prompt
    assert "ANNOYED" in prompt
    assert "DRIVING" in prompt
    assert "DIRECT SCENARIO" in prompt
    assert "hang_up_call" in prompt


def test_call_setup_strict_raises_when_missing_block():
    with pytest.raises(ValueError, match="Missing explicit call_setup"):
        build_call_setup_config({"difficulty": "hard"}, strict=True)

    # Non-strict falls back cleanly to explicit schema defaults.
    cfg = build_call_setup_config({"difficulty": "hard", "situation": "airport"})
    assert cfg.difficulty == "hard"
    assert cfg.situation == "airport"
    assert cfg.customer_personality == "generic"
    assert cfg.customer_mood == "calm"
    assert cfg.call_scope == "full_call"
    assert resolve_ambient_setting({"call_setup": cfg.model_dump()}) == "airport"
    assert "pa_chime" in default_ambient_layers("airport", "hard")
    assert "dynamic_distraction" in default_ambient_layers("airport", "hard")


def test_personality_voice_styles_cover_all_8():
    expected = {
        "kind": "warm",
        "generic": "neutral",
        "introvert": "calm",
        "aggressive": "assertive",
        "analytical": "analytical",
        "skeptical": "assertive",
        "time_pressed": "assertive",
        "price_sensitive": "analytical",
    }
    for pers, style in expected.items():
        assert personality_voice_style(pers) == style
        cfg = CallSetupConfig(customer_personality=pers)  # type: ignore[arg-type]
        assert cfg.customer_personality == pers


def test_strict_objection_scoring_excludes_na_from_overall():
    result = {
        "scores": {
            "tonality": 80,
            "pacing": 80,
            "objection_handling": 75,  # LLM tried to invent a score despite 0 objections
            "talk_listen_ratio": 80,
            "overall": 78,
        },
        "objections": {"total_raised": 0, "total_overcome": 0, "details": []},
        "strengths": ["Clear opening question."],
        "improvements": ["Ask one deeper discovery question before pitching."],
    }
    basic = {"user_word_count": 60, "ai_word_count": 90, "turn_count": 6, "total_words": 150}
    transcript = [
        {"role": "assistant", "content": "Hello?"},
        {"role": "user", "content": "Hi, quick question about your workflow."},
    ]
    _finalize_transcript_analysis(result, basic, transcript=transcript)

    assert result["metrics"]["objection_handling_applicable"] is False
    assert result["scores"]["objection_handling"] is None
    # Active dimensions are all 80 -> overall MUST be 80.0 (not dragged down by 75 or 0).
    assert result["scores"]["overall"] == 80.0
    # Guarantee What went wrong fallback populated when user_turn_coaching was omitted.
    assert len(result["metrics"]["user_turn_coaching"]) == 1


def test_strict_objection_scoring_zero_overcome_has_no_generous_floor():
    obj = normalize_objections(
        {
            "total_raised": 2,
            "total_overcome": 0,
            "details": [
                {"objection": "Too expensive", "overcome": False, "rep_response": "Ok sorry"},
                {"objection": "Not now", "overcome": False, "rep_response": "Bye"},
            ],
        }
    )
    assert objection_handling_from_details(obj) == 15.0

    result = {
        "scores": {
            "tonality": 70,
            "pacing": 70,
            "objection_handling": 68,  # LLM was way too lenient for 0/2 overcome
            "talk_listen_ratio": 70,
            "overall": 70,
        },
        "objections": obj,
        "strengths": [],
        "improvements": ["Acknowledge budget pushback before discounting."],
    }
    _finalize_transcript_analysis(
        result,
        {"user_word_count": 40, "ai_word_count": 80, "turn_count": 4, "total_words": 120},
    )
    assert result["metrics"]["objection_handling_applicable"] is True
    assert result["scores"]["objection_handling"] <= 30.0
    expected_overall = compute_weighted_overall(
        tonality=70.0,
        pacing=70.0,
        talk_listen_ratio=70.0,
        objection_handling=result["scores"]["objection_handling"],
    )
    assert result["scores"]["overall"] == expected_overall


def test_scoring_engine_combine_scores_respects_na_objections():
    engine = ScoringEngine.__new__(ScoringEngine)
    combined = engine._combine_scores(
        {
            "scores": {
                "tonality": 84.0,
                "pacing": 76.0,
                "objection_handling": None,
                "talk_listen_ratio": 80.0,
                "overall": 80.0,
            },
            "metrics": {"objection_handling_applicable": False},
        },
        audio_analysis=None,
    )
    assert combined["objection_handling"] is None
    assert combined["overall"] == int(
        round(
            compute_weighted_overall(
                tonality=84.0,
                pacing=76.0,
                talk_listen_ratio=80.0,
                objection_handling=None,
            )
        )
    )
