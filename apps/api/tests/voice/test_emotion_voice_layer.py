from app.voice.config import VOICE_CONFIG
from app.voice.persona.emotion_voice_layer import apply_emotion_modulation


class _E:
    def __init__(self, v, a, d, de="neutral"):
        self.valence = v
        self.arousal = a
        self.dominance = d
        self.dominant_emotion = de


class _G:
    def __init__(self, g):
        self.gender = g
        self.confidence = 0.9
        self.source = "test"


def test_anger_modulation():
    base = {
        "speech_rate": "100%",
        "pitch": "+0%",
        "volume": "+0dB",
        "filler_hesitation_per_min": 2,
        "openai_voice": "alloy",
    }
    out = apply_emotion_modulation(base, _E(0.5, 0.5, 0.5, "anger"), _G("unknown"))
    assert "openai_voice" in out


def test_sadness_modulation():
    base = {
        "speech_rate": "100%",
        "pitch": "+0%",
        "volume": "+0dB",
        "filler_hesitation_per_min": 2,
        "openai_voice": "alloy",
    }
    out = apply_emotion_modulation(base, _E(0.5, 0.5, 0.5, "sadness"), _G("unknown"))
    assert out["openai_voice"] in (
        VOICE_CONFIG.get("neutral", {}).get("default", "alloy"),
        "alloy",
    )


def test_male_pool():
    base = {
        "speech_rate": "100%",
        "pitch": "+0%",
        "volume": "+0dB",
        "filler_hesitation_per_min": 2,
        "openai_voice": "alloy",
    }
    out = apply_emotion_modulation(base, _E(0.8, 0.7, 0.5), _G("male"))
    assert out["openai_voice"] in VOICE_CONFIG["male"].values()


def test_female_pool():
    base = {
        "speech_rate": "100%",
        "pitch": "+0%",
        "volume": "+0dB",
        "filler_hesitation_per_min": 2,
        "openai_voice": "alloy",
    }
    out = apply_emotion_modulation(base, _E(0.8, 0.5, 0.5), _G("female"))
    assert out["openai_voice"] in VOICE_CONFIG["female"].values()
