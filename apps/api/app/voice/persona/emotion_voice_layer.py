"""
VAD + gender adjustments on top of OCEANVoiceMapper output (non-destructive copy).
"""

from __future__ import annotations

import copy
import re
from typing import Any, Dict

from app.voice.config import VOICE_CONFIG


def _parse_pct(rate: Any) -> int:
    if isinstance(rate, (int, float)):
        return int(rate)
    m = re.search(r"(-?\d+)", str(rate or "100"))
    return int(m.group(1)) if m else 100


def _fmt_pct(n: int) -> str:
    return f"{int(n)}%"


def _parse_pitch(p: Any) -> int:
    m = re.search(r"([+-]?\d+)", str(p or "+0"))
    return int(m.group(1)) if m else 0


def _fmt_pitch(n: int) -> str:
    sign = "+" if n >= 0 else ""
    return f"{sign}{int(n)}%"


def _parse_db(vol: Any) -> int:
    m = re.search(r"([+-]?\d+)", str(vol or "+0"))
    return int(m.group(1)) if m else 0


def _fmt_db(n: int) -> str:
    sign = "+" if n >= 0 else ""
    return f"{sign}{int(n)}dB"


def _select_gender_voice(gender: str, emotion: "EmotionProfile", _vp: Dict[str, Any]) -> str:
    cfg = VOICE_CONFIG
    if gender == "male":
        m = cfg.get("male", {})
        if emotion.arousal > 0.65:
            return m.get("energetic", "fable")
        if emotion.dominance > 0.65:
            return m.get("dominant", "onyx")
        return m.get("default", "echo")
    if gender == "female":
        f = cfg.get("female", {})
        if emotion.valence > 0.65:
            return f.get("warm", "nova")
        if emotion.arousal > 0.65:
            return f.get("energetic", "coral")
        return f.get("default", "shimmer")
    return cfg.get("neutral", {}).get("default", "alloy")


def apply_emotion_modulation(
    voice_params: Dict[str, Any],
    emotion: Any,
    gender: Any,
) -> Dict[str, Any]:
    vp = copy.deepcopy(voice_params)
    vp.setdefault("openai_voice", "alloy")
    vp.setdefault("response_start_delay_ms", 35)
    vp.setdefault("between_sentence_pause_ms", 40)
    vp.setdefault("filler_hesitation_per_min", 3)
    vp.setdefault("pitch_range", "medium")
    er = float(getattr(emotion, "valence", 0.5) or 0.5)
    ar = float(getattr(emotion, "arousal", 0.5) or 0.5)
    dom = float(getattr(emotion, "dominance", 0.5) or 0.5)
    dom_em = str(getattr(emotion, "dominant_emotion", "") or "").lower()

    sp = _parse_pct(vp.get("speech_rate"))
    if er < 0.35:
        sp = max(88, sp - 12)
        vp["pitch_range"] = "low"
        vp["filler_hesitation_per_min"] = int(vp.get("filler_hesitation_per_min", 3) or 0) + 2
    elif er > 0.70:
        sp = min(118, sp + 8)
        wp = vp.get("warmth_phrases")
        if isinstance(wp, list):
            vp["warmth_phrases"] = list(wp) + ["great to connect"]

    if ar > 0.70:
        vp["response_start_delay_ms"] = max(0, int(vp.get("response_start_delay_ms", 35) or 0) - 18)
        vp["between_sentence_pause_ms"] = max(
            28, int(vp.get("between_sentence_pause_ms", 40) or 0) - 12
        )
    elif ar < 0.35:
        vp["response_start_delay_ms"] = min(
            75, int(vp.get("response_start_delay_ms", 35) or 0) + 22
        )
        vp["between_sentence_pause_ms"] = min(
            95, int(vp.get("between_sentence_pause_ms", 40) or 0) + 20
        )

    if dom < 0.35:
        vp["assertiveness"] = "hedged"
        vp["filler_hesitation_per_min"] = int(vp.get("filler_hesitation_per_min", 3) or 0) + 3
    elif dom > 0.70:
        vp["assertiveness"] = "assertive"

    pi = _parse_pitch(vp.get("pitch"))
    vo = _parse_db(vp.get("volume"))

    if dom_em == "anger":
        sp = min(118, sp + 10)
        pi = min(10, pi + 4)
        vo = min(6, vo + 2)
    elif dom_em == "sadness":
        sp = max(88, sp - 10)
        vo = max(-4, vo - 2)
    elif dom_em == "fear":
        vp["filler_hesitation_per_min"] = int(vp.get("filler_hesitation_per_min", 3) or 0) + 5
        vp["pitch_range"] = "high"

    vp["speech_rate"] = _fmt_pct(sp)
    vp["pitch"] = _fmt_pitch(pi)
    vp["volume"] = _fmt_db(vo)
    vp["dominant_emotion"] = dom_em or "neutral"
    vp["valence"] = er
    vp["arousal"] = ar
    vp["dominance"] = dom

    g = str(getattr(gender, "gender", "unknown") or "unknown")
    if g == "nonbinary":
        g = "neutral"
    vp["voice_gender"] = g if g in ("male", "female", "neutral") else "neutral"
    if g in ("male", "female"):
        vp["openai_voice"] = _select_gender_voice(g, emotion, vp)
    elif g == "neutral":
        vp["openai_voice"] = VOICE_CONFIG.get("neutral", {}).get("default", "alloy")

    return vp
