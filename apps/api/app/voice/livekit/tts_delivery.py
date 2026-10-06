"""Map OCEAN + emotion voice_params to LiveKit Inference TTS controls per provider.

Provider capabilities (LiveKit Inference extra_kwargs):

- **cartesia/sonic-3** — emotion, speed (0.6–1.5 or slow/normal/fast), volume (0.5–2.0)
- **inworld/inworld-tts-2** — speaking_rate (0.5–1.5), delivery_mode (STABLE/BALANCED/CREATIVE)
- **deepgram/aura-2** — no prosody knobs (mip_opt_out only); delivery is text + voice identity

Accent and timbre come from the voice id in the worker pool, not from these knobs.
"""

from __future__ import annotations

import re
from typing import Any, Mapping

from app.voice.persona.physiological_speech import PhysiologicalPersona

_CARTESIA_MODEL = "cartesia/sonic-3"
_INWORLD_MODEL = "inworld/inworld-tts-2"
_DEEPGRAM_MODEL = "deepgram/aura-2"

_CARTESIA_EMOTION: dict[str, str] = {
    "anger": "angry",
    "angry": "angry",
    "irritated": "mad",
    "irritation": "mad",
    "hostile": "angry",
    "hostility": "threatened",
    "frustration": "mad",
    "frustrated": "mad",
    "annoyed": "contempt",
    "impatient": "mad",
    "fear": "scared",
    "anxious": "anxious",
    "anxiety": "anxious",
    "sadness": "sad",
    "sad": "sad",
    "disappointed": "disappointed",
    "skeptical": "skeptical",
    "suspicious": "skeptical",
    "curious": "curious",
    "engaged": "content",
    "delighted": "excited",
    "warm": "affectionate",
    "professional": "neutral",
    "neutral": "neutral",
    "calm": "calm",
}


def _parse_speech_rate_pct(rate: Any) -> float:
    if isinstance(rate, (int, float)):
        return max(78.0, min(130.0, float(rate))) / 100.0
    m = re.search(r"(-?\d+)", str(rate or "100"))
    pct = int(m.group(1)) if m else 100
    pct = max(78, min(130, pct))
    return pct / 100.0


def _parse_volume_db(volume: Any) -> float:
    m = re.search(r"([+-]?\d+)", str(volume or "+0"))
    return float(m.group(1)) if m else 0.0


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _speech_rate_multiplier(
    voice_params: Mapping[str, Any],
    emotion_persona: str,
) -> float:
    mult = _parse_speech_rate_pct(voice_params.get("speech_rate"))
    if emotion_persona == PhysiologicalPersona.IRRITATED_EXEC_DAVE.value:
        mult += 0.12
    dom = str(voice_params.get("dominant_emotion") or "").lower()
    if dom in {"anger", "angry", "irritated", "frustrated", "impatient"}:
        mult += 0.06
    elif dom in {"sadness", "sad", "fear", "anxious"}:
        mult -= 0.06
    try:
        arousal = float(voice_params.get("arousal", 0.5) or 0.5)
    except (TypeError, ValueError):
        arousal = 0.5
    mult += (arousal - 0.5) * 0.12
    return _clamp(mult, 0.78, 1.35)


def _cartesia_emotion(
    voice_params: Mapping[str, Any],
    emotion_persona: str,
) -> str | None:
    if emotion_persona == PhysiologicalPersona.IRRITATED_EXEC_DAVE.value:
        return "angry"
    dom = str(voice_params.get("dominant_emotion") or "neutral").strip().lower()
    if dom in _CARTESIA_EMOTION:
        mapped = _CARTESIA_EMOTION[dom]
        if mapped == "neutral":
            return None
        return mapped
    try:
        valence = float(voice_params.get("valence", 0.5) or 0.5)
        arousal = float(voice_params.get("arousal", 0.5) or 0.5)
    except (TypeError, ValueError):
        return None
    if arousal > 0.72 and valence < 0.38:
        return "angry"
    if valence > 0.72 and arousal > 0.55:
        return "content"
    if arousal < 0.32:
        return "calm"
    return None


def _cartesia_volume(voice_params: Mapping[str, Any]) -> float | None:
    db = _parse_volume_db(voice_params.get("volume"))
    if abs(db) < 0.5:
        return None
    # Rough dB → linear gain around 1.0
    linear = 10 ** (db / 20.0)
    return _clamp(linear, 0.85, 1.25)


def _inworld_delivery_mode(voice_params: Mapping[str, Any], emotion_persona: str) -> str:
    if emotion_persona == PhysiologicalPersona.IRRITATED_EXEC_DAVE.value:
        return "CREATIVE"
    dom = str(voice_params.get("dominant_emotion") or "").lower()
    if dom in {"anger", "angry", "irritated", "frustrated"}:
        return "CREATIVE"
    formal = bool(voice_params.get("formal_register"))
    try:
        arousal = float(voice_params.get("arousal", 0.5) or 0.5)
    except (TypeError, ValueError):
        arousal = 0.5
    if formal or arousal < 0.35:
        return "STABLE"
    if arousal > 0.68:
        return "CREATIVE"
    return "BALANCED"


def build_provider_tts_extras(
    voice_params: Mapping[str, Any] | None,
    emotion_persona: str,
) -> dict[str, dict[str, Any]]:
    """Provider-keyed extra_kwargs safe to pass through LiveKit Inference TTS."""
    vp = voice_params or {}
    rate = _speech_rate_multiplier(vp, emotion_persona)

    cartesia: dict[str, Any] = {"speed": _clamp(rate, 0.6, 1.5)}
    emotion = _cartesia_emotion(vp, emotion_persona)
    if emotion:
        cartesia["emotion"] = emotion
    vol = _cartesia_volume(vp)
    if vol is not None:
        cartesia["volume"] = vol

    inworld: dict[str, Any] = {
        "speaking_rate": _clamp(rate, 0.5, 1.5),
        "delivery_mode": _inworld_delivery_mode(vp, emotion_persona),
    }

    return {
        _CARTESIA_MODEL: cartesia,
        _INWORLD_MODEL: inworld,
        _DEEPGRAM_MODEL: {},
    }


def llm_max_completion_tokens(
    voice_params: Mapping[str, Any] | None,
    emotion_persona: str,
) -> int:
    """Cap generation so buyers do not monologue on the phone."""
    vp = voice_params or {}
    if emotion_persona == PhysiologicalPersona.IRRITATED_EXEC_DAVE.value:
        return 72
    resp_len = str(vp.get("response_length") or "moderate").lower()
    if resp_len == "brief":
        return 96
    if resp_len == "elaborate":
        return 160
    return 120
