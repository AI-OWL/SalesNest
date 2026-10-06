"""LiveKit Inference TTS delivery mapping from persona voice_params."""

from app.voice.livekit.tts_delivery import (
    build_provider_tts_extras,
    llm_max_completion_tokens,
)
from app.voice.persona.physiological_speech import PhysiologicalPersona


def test_cartesia_gets_emotion_and_speed_for_irritated_persona():
    extras = build_provider_tts_extras(
        {"speech_rate": "100%", "dominant_emotion": "neutral"},
        PhysiologicalPersona.IRRITATED_EXEC_DAVE.value,
    )
    cart = extras["cartesia/sonic-3"]
    assert cart["emotion"] == "angry"
    assert cart["speed"] >= 1.1


def test_deepgram_extras_stay_empty():
    extras = build_provider_tts_extras(
        {"speech_rate": "110%", "dominant_emotion": "anger"},
        PhysiologicalPersona.SOURCE_FILTER.value,
    )
    assert extras["deepgram/aura-2"] == {}


def test_neutral_buyer_omits_cartesia_emotion():
    extras = build_provider_tts_extras(
        {"speech_rate": "100%", "dominant_emotion": "neutral", "valence": 0.5, "arousal": 0.5},
        PhysiologicalPersona.SOURCE_FILTER.value,
    )
    assert "emotion" not in extras["cartesia/sonic-3"]


def test_inworld_speaking_rate_and_delivery_mode():
    extras = build_provider_tts_extras(
        {"speech_rate": "95%", "formal_register": True, "arousal": 0.3},
        PhysiologicalPersona.SOURCE_FILTER.value,
    )
    iw = extras["inworld/inworld-tts-2"]
    assert 0.5 <= iw["speaking_rate"] <= 1.5
    assert iw["delivery_mode"] == "STABLE"


def test_llm_token_cap_short_for_irritated():
    assert llm_max_completion_tokens({}, PhysiologicalPersona.IRRITATED_EXEC_DAVE.value) == 72
    assert llm_max_completion_tokens({"response_length": "brief"}, "source_filter") == 96
