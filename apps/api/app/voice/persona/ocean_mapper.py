"""
OCEAN Voice Mapper — Maps Big Five personality scores to voice parameters.

Inputs:  O, C, E, A, N — each 0-100.
Outputs: voice_params dict with all acoustic + linguistic parameters.
"""

from typing import Any, Dict, List


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


class OCEANVoiceMapper:
    """
    Derives all voice parameters from a set of OCEAN scores.
    All scores are 0-100.
    """

    def __init__(self, O: float, C: float, E: float, A: float, N: float) -> None:
        self.O = _clamp(O, 0, 100)  # Openness
        self.C = _clamp(C, 0, 100)  # Conscientiousness
        self.E = _clamp(E, 0, 100)  # Extraversion
        self.A = _clamp(A, 0, 100)  # Agreeableness
        self.N = _clamp(N, 0, 100)  # Neuroticism

    def get_params(self) -> Dict[str, Any]:
        return {
            # ── SSML Prosody ─────────────────────────────────────────────────
            "speech_rate": self._speech_rate(),
            "pitch": self._pitch(),
            "pitch_range": self._pitch_range(),
            "volume": self._volume(),
            # ── TTS Voice Selection ──────────────────────────────────────────
            "openai_voice": self._openai_voice(),
            "coqui_speaker": "",  # path set externally if using Coqui
            # ── Linguistic Behaviour ─────────────────────────────────────────
            "filler_hesitation_per_min": self._filler_hesitation(),
            "filler_social_per_min": self._filler_social(),
            "pause_mid_sentence": self.N > 40,
            "pause_before_key_point": self.C > 60,
            "warmth_phrases": self._warmth_phrases(),
            "assertiveness": self._assertiveness(),
            "response_length": self._response_length(),
            "empathy_level": self._empathy_level(),
            "humor_allowed": self.E > 65 and self.O > 60,
            "uses_analogies": self.O > 70,
            "formal_register": self.C > 70 and self.E < 40,
            # ── Conversation Behaviour ───────────────────────────────────────
            "barge_in_yield_phrases": self._yield_phrases(),
            "silence_style": self._silence_style(),
            "opening_style": self._opening_style(),
            "closing_style": self._closing_style(),
            # ── Turn Pacing ──────────────────────────────────────────────────
            "response_start_delay_ms": self._response_delay_ms(),
            "between_sentence_pause_ms": self._between_sentence_pause_ms(),
        }

    # ── Prosody ────────────────────────────────────────────────────────────────

    def _speech_rate(self) -> str:
        # C drives precision (slower), E drives energy (faster)
        base = 100.0
        base += (self.E - 50) * 0.32  # cap how “machine-gun” fast high-E sounds
        base -= (self.C - 50) * 0.22
        pct = _clamp(base, 88.0, 118.0)  # slower ceiling → more human on TTS
        return f"{int(pct)}%"

    def _pitch(self) -> str:
        # E drives pitch up
        shift = (self.E - 50) * 0.18
        shift = _clamp(shift, -8.0, 10.0)
        sign = "+" if shift >= 0 else ""
        return f"{sign}{int(shift)}%"

    def _pitch_range(self) -> str:
        # O drives pitch variation
        if self.O > 65:
            return "high"
        if self.O < 35:
            return "low"
        return "medium"

    def _volume(self) -> str:
        # E drives volume
        shift = (self.E - 50) * 0.14
        shift = _clamp(shift, -3.0, 4.0)
        sign = "+" if shift >= 0 else ""
        return f"{sign}{int(shift)}dB"

    # ── Voice selection ────────────────────────────────────────────────────────

    def _openai_voice(self) -> str:
        """
        Exact mapping from spec:
        High E(>70)+High A(>65)  → nova
        High E(>70)+Low A(<40)   → fable
        Low E(<35)+High C(>65)   → onyx
        Low E(<35)+Low C(<40)    → echo
        High O(>70)+High E(>55)  → shimmer
        Default                  → alloy
        """
        if self.E > 70 and self.A > 65:
            return "nova"
        if self.E > 70 and self.A < 40:
            return "coral"  # warmer / less theatrical than fable (less “robot play”)
        if self.E < 35 and self.C > 65:
            return "onyx"
        if self.E < 35 and self.C < 40:
            return "echo"
        if self.O > 70 and self.E > 55:
            return "shimmer"
        return "alloy"

    # ── Linguistic ─────────────────────────────────────────────────────────────

    def _filler_hesitation(self) -> int:
        # N drives "um"/"uh" (higher neuroticism = more hesitation)
        return int(_clamp(self.N * 0.3, 0, 20))

    def _filler_social(self) -> int:
        # A drives "you know"/"right?" (higher agreeableness = more social fillers)
        return int(_clamp(self.A * 0.2, 0, 15))

    def _warmth_phrases(self) -> List[str]:
        phrases = []
        if self.A > 60:
            phrases += ["absolutely", "of course", "great question", "I understand"]
        if self.A > 75:
            phrases += ["I really appreciate that", "that means a lot", "wonderful"]
        if self.E > 65:
            phrases += ["exactly!", "love that", "yes, totally"]
        return phrases

    def _assertiveness(self) -> str:
        if self.E > 65 and self.A < 50:
            return "assertive"
        if self.N > 55 or self.A > 70:
            return "hedged"
        return "neutral"

    def _response_length(self) -> str:
        if self.E > 65 and self.O > 60:
            return "elaborate"
        if self.C > 65 and self.E < 45:
            return "brief"
        return "moderate"

    def _empathy_level(self) -> str:
        if self.A > 65:
            return "high"
        if self.A < 35:
            return "low"
        return "medium"

    # ── Conversation behaviour ─────────────────────────────────────────────────

    def _yield_phrases(self) -> List[str]:
        phrases = ["Sorry — go ahead.", "Please, go on."]
        if self.A > 65:
            phrases += ["Oh, of course — you first!", "Go ahead, I'm listening."]
        if self.E > 65:
            phrases += ["Wait — you go!", "Sorry, go ahead!"]
        return phrases

    def _silence_style(self) -> str:
        if self.A > 65:
            return "gentle"
        if self.E > 65 and self.C > 55:
            return "direct"
        return "neutral"

    def _opening_style(self) -> str:
        if self.E > 65 and self.A > 65:
            return "warm_energetic"
        if self.C > 65 and self.E < 45:
            return "formal_precise"
        if self.O > 65 and self.E > 65:
            return "creative_curious"
        if self.N > 60:
            return "gentle_careful"
        return "default"

    def _closing_style(self) -> str:
        if self.A > 65 or self.E > 65:
            return "warm"
        if self.C > 65 and self.E < 45:
            return "brief"
        if self.O > 65:
            return "elaborate"
        return "warm"

    # ── Turn pacing ────────────────────────────────────────────────────────────

    def _response_delay_ms(self) -> int:
        # C drives "thinking" pause before speaking (capped low in main_loop too)
        base = (self.C / 100) * 120
        base -= (self.E / 100) * 50
        return int(_clamp(base, 0, 90))

    def _between_sentence_pause_ms(self) -> int:
        # C+N → pauses between sentences (streaming adds its own cap)
        base = 40 + (self.C / 100) * 50 + (self.N / 100) * 35
        return int(_clamp(base, 35, 95))
