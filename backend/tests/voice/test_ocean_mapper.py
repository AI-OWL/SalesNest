"""
Tests for OCEANVoiceMapper.
"""

import pytest
from voice.persona.ocean_mapper import OCEANVoiceMapper


def mapper(O=50, C=50, E=50, A=50, N=50):
    return OCEANVoiceMapper(O=O, C=C, E=E, A=A, N=N)


# ── Voice selection ───────────────────────────────────────────────────────────

class TestVoiceSelection:
    def test_high_e_high_a_voice(self):
        m = mapper(E=80, A=70)
        assert m._openai_voice() == "nova"

    def test_high_e_low_a_voice(self):
        m = mapper(E=80, A=30)
        assert m._openai_voice() == "coral"

    def test_low_e_high_c_voice(self):
        m = mapper(E=30, C=75)
        assert m._openai_voice() == "onyx"

    def test_low_e_low_c_voice(self):
        m = mapper(E=30, C=30)
        assert m._openai_voice() == "echo"

    def test_high_o_high_e_voice(self):
        m = mapper(O=80, E=65)
        assert m._openai_voice() == "shimmer"

    def test_default_voice(self):
        m = mapper(O=50, C=50, E=50, A=50, N=50)
        assert m._openai_voice() == "alloy"


# ── Speech rate range ─────────────────────────────────────────────────────────

class TestSpeechRate:
    def test_rate_in_range_high_e(self):
        m = mapper(E=100, C=20)
        rate = m._speech_rate()
        pct = int(rate.replace("%", ""))
        assert 85 <= pct <= 145, f"Rate out of range: {rate}"

    def test_rate_in_range_low_e(self):
        m = mapper(E=0, C=80)
        rate = m._speech_rate()
        pct = int(rate.replace("%", ""))
        assert 85 <= pct <= 145, f"Rate out of range: {rate}"

    def test_rate_format(self):
        m = mapper()
        assert m._speech_rate().endswith("%")


# ── All params present ────────────────────────────────────────────────────────

REQUIRED_KEYS = [
    "speech_rate", "pitch", "pitch_range", "volume",
    "openai_voice", "coqui_speaker",
    "filler_hesitation_per_min", "filler_social_per_min",
    "pause_mid_sentence", "pause_before_key_point",
    "warmth_phrases", "assertiveness", "response_length",
    "empathy_level", "humor_allowed", "uses_analogies", "formal_register",
    "barge_in_yield_phrases", "silence_style", "opening_style", "closing_style",
    "response_start_delay_ms", "between_sentence_pause_ms",
]


def test_all_params_present():
    m = mapper(O=60, C=60, E=60, A=60, N=40)
    params = m.get_params()
    for key in REQUIRED_KEYS:
        assert key in params, f"Missing key: {key}"


def test_response_delay_range():
    for E in [0, 25, 50, 75, 100]:
        for C in [0, 25, 50, 75, 100]:
            m = mapper(E=E, C=C)
            delay = m._response_delay_ms()
            assert 0 <= delay <= 300, f"Delay out of range: {delay} (E={E}, C={C})"


def test_between_sentence_pause_range():
    for C in [0, 50, 100]:
        for N in [0, 50, 100]:
            m = mapper(C=C, N=N)
            pause = m._between_sentence_pause_ms()
            assert 80 <= pause <= 250, f"Pause out of range: {pause}"
