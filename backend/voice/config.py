"""
Voice Agent Settings — all configuration via environment variables.
No Azure, no Redis. OpenAI TTS + in-memory session store.
"""

from typing import Literal

from pydantic_settings import BaseSettings


class VoiceAgentSettings(BaseSettings):
    # ── API Keys ────────────────────────────────────────────────────────────
    OPENAI_API_KEY: str = ""
    DEEPGRAM_API_KEY: str = ""
    GOOGLE_AI_KEY: str = ""  # optional — LLM fallback

    # ── TTS ─────────────────────────────────────────────────────────────────
    # "openai" | "coqui"  (azure removed per requirements)
    TTS_PROVIDER: Literal["openai", "coqui"] = "openai"
    TTS_OPENAI_MODEL: str = "gpt-4o-mini-tts"
    TTS_OPENAI_DEFAULT_VOICE: str = "nova"
    # Only used with gpt-4o-mini-tts — guides natural, non-robotic delivery
    TTS_NATURAL_INSTRUCTIONS: str = (
        "Sound like a real person on a casual phone call: warm, natural intonation, "
        "conversational rhythm—not robotic, not like a newsreader or GPS. "
        "Vary pace slightly between phrases; brief pauses between thoughts are fine."
    )

    # ── STT ─────────────────────────────────────────────────────────────────
    STT_SAMPLE_RATE: int = 16000
    STT_LANGUAGE: str = "en-US"
    STT_CONFIDENCE_MIN: float = 0.65

    # ── VAD thresholds ──────────────────────────────────────────────────────
    VAD_THRESHOLD: float = 0.32     # lower = softer / quieter voices picked up
    VAD_SILENCE_MS: int = 520       # longer = less chopping mid-phrase for soft speakers
    VAD_SPEECH_PAD_MS: int = 80
    VAD_FRAME_MS: int = 30          # process every N ms

    # ── Silence tiers (seconds) ─────────────────────────────────────────────
    SILENCE_HOLD_SEC: float = 3.5
    SILENCE_CHECKIN_SEC: float = 8.0
    SILENCE_REENGAGE_SEC: float = 12.0
    SILENCE_CLOSE_SEC: float = 18.0

    # ── LLM ─────────────────────────────────────────────────────────────────
    LLM_MODEL: str = "gpt-4o"
    LLM_FALLBACK_MODEL: str = "gemini-1.5-flash"
    LLM_MAX_TOKENS: int = 300
    LLM_TEMPERATURE: float = 0.85
    LLM_HISTORY_WINDOW: int = 20    # last N messages kept in context

    # ── Barge-in ────────────────────────────────────────────────────────────
    BARGE_IN_ENABLED: bool = True
    BARGE_IN_GRACE_MS: int = 150    # ignore VAD for first N ms of bot speech

    model_config = {"env_file": ".env", "extra": "ignore"}


voice_settings = VoiceAgentSettings()
