"""
SSML Builder — Converts LLM text output into pronunciation-ready text.

OpenAI TTS ignores SSML, so we focus on:
- Converting "..." → meaningful pauses (represented as delay signals)
- Converting em-dashes → short pauses
- Stripping any markdown artefacts
- Applying ±3% speed variation per sentence for natural rhythm

For a future Azure/SSML provider, the full SSML generation is also here.
"""

import random
import re
from typing import Any, Dict

# ── Plain text normalisation (all providers) ──────────────────────────────────


# Stage directions the model sometimes writes; TTS must never speak these aloud.
_BRACKET_CUE = re.compile(r"\[[^\]]{1,40}\]")
_PAREN_STAGE = re.compile(
    r"\((?:sighs?|sighing|breaths?|breathing|clears?\s+throat|gasps?|grunts?|"
    r"laughs?|chuckles?|pauses?|exhales?|inhales?|coughs?)\)",
    re.IGNORECASE,
)
_STANDALONE_CUE = re.compile(
    r"(?i)(?<!\w)(?:\*+)?(sighs?|sighing|breaths?|breathing|clears?\s+throat|"
    r"gasps?|grunts?|exhales?|inhales?)(?:\*+)?(?!\w)"
)


def strip_stage_directions(text: str) -> str:
    """
    Remove emotion / breath stage directions so TTS expresses tone in the voice,
    not by speaking the word "breath" or "[sigh]".
    """
    if not text:
        return ""
    out = _BRACKET_CUE.sub(" ", text)
    out = _PAREN_STAGE.sub(" ", out)
    out = _STANDALONE_CUE.sub(" ", out)
    out = re.sub(r"\s{2,}", " ", out)
    return out.strip(" ,.-")


def normalise_for_tts(text: str) -> str:
    """
    Clean LLM output so TTS renders it naturally.
    - Strip stage directions ([sigh], breath, etc.) — never speak them
    - Strip markdown
    - Expand common abbreviations
    - Normalise whitespace
    """
    text = strip_stage_directions(text)
    # Remove markdown bold/italic
    text = re.sub(r"\*{1,3}(.*?)\*{1,3}", r"\1", text)
    # Remove markdown headers
    text = re.sub(r"^#{1,6}\s+", "", text, flags=re.MULTILINE)
    # Remove bullet points
    text = re.sub(r"^\s*[-*•]\s+", "", text, flags=re.MULTILINE)
    # Remove numbered lists
    text = re.sub(r"^\s*\d+\.\s+", "", text, flags=re.MULTILINE)
    # Convert em-dash to pause + text
    text = text.replace("—", " — ")
    # Collapse multiple spaces
    text = re.sub(r" {2,}", " ", text)
    return text.strip()


def strip_ssml_tags(ssml: str) -> str:
    """Remove all XML/SSML tags, return clean text."""
    return re.sub(r"<[^>]+>", "", ssml).strip()


# ── SSML construction (for future Azure support) ──────────────────────────────


def text_to_ssml(text: str, voice_params: Dict[str, Any], provider: str = "openai") -> str:
    """
    Convert text + voice_params into SSML (for Azure) or normalised plain text (for OpenAI).
    """
    clean = normalise_for_tts(text)

    if provider == "openai":
        # OpenAI ignores SSML — return clean plain text
        return clean

    # ── Full SSML for Azure ───────────────────────────────────────────────────
    speech_rate = voice_params.get("speech_rate", "100%")
    pitch = voice_params.get("pitch", "+0%")
    between_ms = voice_params.get("between_sentence_pause_ms", 120)
    azure_voice = voice_params.get("azure_voice", "en-US-AriaNeural")

    ssml_body = _convert_text_to_ssml_body(clean, between_ms)
    ssml_body = add_natural_variation(ssml_body, voice_params)

    return (
        f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">'
        f'<voice name="{azure_voice}">'
        f'<prosody rate="{speech_rate}" pitch="{pitch}">'
        f"{ssml_body}"
        f"</prosody>"
        f"</voice>"
        f"</speak>"
    )


def _convert_text_to_ssml_body(text: str, between_ms: int) -> str:
    """Apply SSML markup rules to text."""
    # Escape XML special chars
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    # "..." → thinking pause
    text = re.sub(r"\.{3}", f'<break time="350ms"/>', text)
    # "—" → shorter pause
    text = re.sub(r"\s*—\s*", f'<break time="180ms"/>', text)
    # Comma before conjunction → brief pause
    text = re.sub(
        r",\s+(and|but|so|because|yet|or)\b",
        lambda m: f'<break time="120ms"/> {m.group(1)}',
        text,
    )
    # Sentence boundary pause
    text = re.sub(
        r"([.!?])\s+",
        lambda m: m.group(1) + f'<break time="{between_ms}ms"/> ',
        text,
    )
    # Emphasis on *word*
    text = re.sub(r"\*(.*?)\*", r'<emphasis level="moderate">\1</emphasis>', text)
    # Question prosody
    if text.strip().endswith("?"):
        text = f'<prosody pitch="+2%">{text}</prosody>'

    return text


def add_natural_variation(ssml_body: str, voice_params: Dict[str, Any]) -> str:
    """
    Randomly vary rate ±3% and pitch ±2% per sentence.
    Prevents the machine-gun rhythm of constant-rate TTS.
    Only applied when using SSML (Azure).
    """
    sentences = re.split(r"(<break[^/]*/?>)", ssml_body)
    varied = []
    for part in sentences:
        if part.startswith("<break"):
            varied.append(part)
            continue
        if len(part.strip()) < 10:
            varied.append(part)
            continue
        rate_delta = random.uniform(-3, 3)
        pitch_delta = random.uniform(-2, 2)
        rate_str = f"{100 + rate_delta:.0f}%"
        pitch_str = f"{'+' if pitch_delta >= 0 else ''}{pitch_delta:.0f}%"
        varied.append(f'<prosody rate="{rate_str}" pitch="{pitch_str}">{part}</prosody>')

    return "".join(varied)
