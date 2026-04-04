"""
Voice Agent Settings — all configuration via environment variables.
No Azure, no Redis. OpenAI TTS + in-memory session store.
"""

from typing import Any, Dict, Literal

from pydantic_settings import BaseSettings

# Gender-pooled OpenAI TTS voices (override via env-driven settings if needed).
VOICE_CONFIG: Dict[str, Dict[str, str]] = {
    "male": {"energetic": "fable", "dominant": "onyx", "default": "echo"},
    "female": {"warm": "nova", "energetic": "coral", "default": "shimmer"},
    "neutral": {"default": "alloy"},
}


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
        "Speak in a natural American English (U.S.) accent only—like a real person on a casual U.S. phone call. "
        "Warm, natural intonation and conversational rhythm—not robotic, not like a newsreader or GPS. "
        "Do not use British or other regional accents; do not switch languages. "
        "Vary pace slightly between phrases; brief pauses between thoughts are fine."
    )

    # ── STT ─────────────────────────────────────────────────────────────────
    STT_SAMPLE_RATE: int = 16000
    STT_LANGUAGE: str = "en-US"
    STT_CONFIDENCE_MIN: float = 0.65

    # ── VAD thresholds ──────────────────────────────────────────────────────
    # Slightly higher threshold + longer silence = fewer false triggers from room noise;
    # longer silence helps natural pauses mid-sentence without splitting the utterance.
    VAD_THRESHOLD: float = 0.38
    # Shorter silence = faster end-of-utterance (snappier turns). Increase if mic noise splits sentences.
    # Lower = faster end-of-utterance (snappier bot replies). Raise if room noise splits sentences.
    VAD_SILENCE_MS: int = 420
    VAD_MAX_UTTERANCE_SEC: float = 55.0  # split very long monologues so STT still runs
    VAD_SPEECH_PAD_MS: int = 60
    VAD_FRAME_MS: int = 30  # process every N ms

    # ── User idle (no mic activity) ──────────────────────────────────────────
    # One timer only — no stacked “take your time / check-in / LLM” prompts (reduces dual audio + robotic clutter).
    # Longer pause before auto hangup so reps can think without losing the call (~1 min felt too tight).
    SILENCE_IDLE_CLOSE_SEC: float = 90.0
    # SalesNest training WebSocket (/api/voice/agent/ws/…) — stay connected while the rep thinks/speaks
    TRAINING_COMPAT_IDLE_CLOSE_SEC: float = 600.0

    # Legacy names (silence handler v1) — unused when single-tier idle close is enabled
    SILENCE_HOLD_SEC: float = 5.0
    SILENCE_CHECKIN_SEC: float = 12.0
    SILENCE_REENGAGE_SEC: float = 20.0
    SILENCE_CLOSE_SEC: float = 40.0

    # Hard cap for closing / silence TTS so a stuck API cannot block the session for minutes.
    TTS_CLOSING_TIMEOUT_SEC: float = 18.0

    # ── LLM ─────────────────────────────────────────────────────────────────
    # Override LLM_MODEL in .env — gpt-4o-mini reduces time-to-first-token vs gpt-4o for voice turns.
    LLM_MODEL: str = "gpt-4o-mini"
    LLM_FALLBACK_MODEL: str = "gemini-1.5-flash"
    LLM_MAX_TOKENS: int = 240
    LLM_TEMPERATURE: float = 0.85
    LLM_HISTORY_WINDOW: int = 20  # last N messages kept in context

    # ── Barge-in ────────────────────────────────────────────────────────────
    BARGE_IN_ENABLED: bool = True
    # Longer grace = bot is less likely to cancel itself when the user is still finishing a word.
    BARGE_IN_GRACE_MS: int = 380

    model_config = {"env_file": ".env", "extra": "ignore"}


voice_settings = VoiceAgentSettings()
