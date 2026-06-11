"""
Voice Selector — OCEAN → TTS voice choice wrapper.
(Logic lives in ocean_mapper.py; this exposes a simple function.)
"""

from typing import Any, Dict, Optional

from app.voice.persona.ocean_mapper import OCEANVoiceMapper


def select_voice(ocean: Dict[str, float]) -> str:
    """Return the OpenAI voice name for a given OCEAN dict."""
    mapper = OCEANVoiceMapper(
        O=ocean.get("O", 50),
        C=ocean.get("C", 50),
        E=ocean.get("E", 50),
        A=ocean.get("A", 50),
        N=ocean.get("N", 50),
    )
    return mapper._openai_voice()


def get_all_voice_params(ocean: Dict[str, float]) -> Dict[str, Any]:
    """Return the full voice_params dict for a given OCEAN dict."""
    mapper = OCEANVoiceMapper(
        O=ocean.get("O", 50),
        C=ocean.get("C", 50),
        E=ocean.get("E", 50),
        A=ocean.get("A", 50),
        N=ocean.get("N", 50),
    )
    return mapper.get_params()


def get_all_voice_params_enhanced(
    ocean: Dict[str, float],
    emotion_profile: Optional[Any] = None,
    gender_result: Optional[Any] = None,
) -> Dict[str, Any]:
    """OCEAN base params, then VAD + gender-aware voice pool (additive)."""
    base = get_all_voice_params(ocean)
    g = getattr(gender_result, "gender", None) if gender_result else None
    if emotion_profile is None and (not g or str(g) == "unknown"):
        return base
    from app.voice.persona.emotion_voice_layer import apply_emotion_modulation

    class _Neutral:
        valence = arousal = dominance = 0.5
        dominant_emotion = "neutral"

    class _UnknownGender:
        gender = "unknown"
        confidence = 0.0
        source = "none"

    emo = emotion_profile or _Neutral()
    gen = gender_result or _UnknownGender()
    return apply_emotion_modulation(base, emo, gen)
