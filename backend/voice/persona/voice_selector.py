"""
Voice Selector — OCEAN → TTS voice choice wrapper.
(Logic lives in ocean_mapper.py; this exposes a simple function.)
"""

from typing import Any, Dict

from voice.persona.ocean_mapper import OCEANVoiceMapper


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
