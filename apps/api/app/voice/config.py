"""
Voice Agent Settings — all configuration via environment variables.
No Azure, no Redis. OpenAI TTS + in-memory session store.
"""

from typing import Any, Dict, Literal

from pydantic import field_validator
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
    # Pre-recorded STT model (see Deepgram docs). `nova-2` may 403 on some projects; `nova-2-general` is widely available.
    DEEPGRAM_MODEL: str = "nova-2-general"
    # Prerecorded /listen: smart_format adds server-side post-processing latency. False = faster STT.
    DEEPGRAM_BATCH_SMART_FORMAT: bool = False
    GOOGLE_AI_KEY: str = ""  # optional — LLM fallback

    @field_validator("DEEPGRAM_API_KEY", mode="before")
    @classmethod
    def _strip_deepgram_key(cls, v: object) -> str:
        if v is None:
            return ""
        return str(v).strip()

    # ── TTS ─────────────────────────────────────────────────────────────────
    # "openai" | "coqui"  (azure removed per requirements)
    TTS_PROVIDER: Literal["openai", "coqui"] = "openai"
    TTS_OPENAI_MODEL: str = "gpt-4o-mini-tts"
    # Training compat WS: optional override (e.g. tts-1 for max speed, worse prosody). Empty = same as TTS_OPENAI_MODEL.
    # Prefer low-latency voice for training sessions.
    TTS_TRAINING_OPENAI_MODEL: str = "tts-1"
    TTS_OPENAI_DEFAULT_VOICE: str = "nova"
    # Only used with gpt-4o-mini-tts — steers delivery away from flat / corporate TTS
    TTS_NATURAL_INSTRUCTIONS: str = (
        "Casual phone call: warm, human pacing, contractions, light emotion; short clauses. "
        "Never corporate, never assistant-speak, never lists."
    )
    # Upper bound per TTS request so a stuck provider cannot freeze a turn.
    TTS_STREAM_TIMEOUT_SEC: float = 14.0

    # ── STT (Deepgram primary; see voice/core/stt_client.py) ─────────────────
    # Requires DEEPGRAM_API_KEY. Model: nova-2 via REST; on failure / no key → Whisper.
    STT_SAMPLE_RATE: int = 16000
    STT_LANGUAGE: str = "en-US"
    # Minimum Deepgram confidence before dropping a turn (non-training). Lower = more
    # accented / non-native speech kept; higher = stricter noise rejection.
    STT_CONFIDENCE_MIN: float = 0.78
    # When True (default), relax STT gates + utterance classifier slightly for ESL / accents.
    # Set STT_ACCENT_FRIENDLY=false for the original stricter behaviour.
    STT_ACCENT_FRIENDLY: bool = True
    # Realtime STT timeout window for Deepgram prerecorded /listen requests.
    # Keep this tight so voice turns do not stall for 10-45s under network/API hiccups.
    STT_DEEPGRAM_TIMEOUT_MIN_SEC: float = 4.0
    STT_DEEPGRAM_TIMEOUT_MAX_SEC: float = 9.0
    # Whisper fallback can be very slow on longer clips; cap both duration and timeout.
    STT_WHISPER_FALLBACK_TIMEOUT_SEC: float = 7.0
    STT_WHISPER_FALLBACK_MAX_AUDIO_SEC: float = 4.0

    # ── VAD thresholds ──────────────────────────────────────────────────────
    # Higher threshold + longer trailing silence + energy floor reduce laughter/noise triggers.
    # Longer VAD_SILENCE_MS waits for a full thought before STT (fewer mid-sentence cuts).
    # ~0.84 balances false noise triggers vs dropping quiet / distant mics (0.87 was too strict in the field).
    VAD_THRESHOLD: float = 0.84
    VAD_SILENCE_MS: int = 800
    # Training WS: trailing silence before an utterance is "complete" and we run STT -> LLM.
    # Keep this higher than legacy fast values so reps can pause briefly without being cut off.
    # compat_router applies a small fast-mode reduction and a floor.
    TRAINING_COMPAT_VAD_SILENCE_MS: int = 420
    # Split very long monologues so STT still runs. Cap at 10 min continuous speech before forced flush.
    VAD_MAX_UTTERANCE_SEC: float = 20.0
    # Allow short backchannels (“yeah”, “ok”) to finalize without waiting for a long minimum.
    VAD_MIN_UTTERANCE_MS: int = 300
    VAD_ENERGY_FLOOR_DBFS: float = -37.0
    # Compat WS: if strict gate zeros a chunk, still pass raw mic to VAD when energy is above this (quiet talk).
    # Must be more negative (quieter) than the strict gate so faint room noise does not use the bypass.
    VAD_NOISE_GATE_SOFT_BYPASS_DBFS: float = -43.0
    VAD_SPEECH_PAD_MS: int = 300
    VAD_FRAME_MS: int = 30  # process every N ms

    # ── User idle (no mic activity) ──────────────────────────────────────────
    # One timer only — no stacked “take your time / check-in / LLM” prompts (reduces dual audio + robotic clutter).
    # Longer pause before auto hangup so reps can think without losing the call (~1 min felt too tight).
    SILENCE_IDLE_CLOSE_SEC: float = 90.0
    # SalesNest training WebSocket (/api/voice/agent/ws/…) — no mic/speech activity before auto hangup (resets on VAD speech).
    TRAINING_COMPAT_IDLE_CLOSE_SEC: float = 1200.0  # 20 min

    # Hard wall-clock cap for training compat sessions (seconds). Graceful goodbye at limit; 0 disables.
    VOICE_SESSION_MAX_DURATION_SEC: float = 1200.0  # 20 min

    # Legacy names (silence handler v1) — unused when single-tier idle close is enabled
    SILENCE_HOLD_SEC: float = 5.0
    SILENCE_CHECKIN_SEC: float = 12.0
    SILENCE_REENGAGE_SEC: float = 20.0
    SILENCE_CLOSE_SEC: float = 40.0

    # Hard cap for closing / silence TTS so a stuck API cannot block the session for minutes.
    TTS_CLOSING_TIMEOUT_SEC: float = 18.0
    # Guard against stuck turn generation (LLM/TTS/network). Prevents sessions that never answer.
    VOICE_TURN_TIMEOUT_SEC: float = 24.0

    # ── LLM ─────────────────────────────────────────────────────────────────
    # Override LLM_MODEL in .env — gpt-4o-mini reduces time-to-first-token vs gpt-4o for voice turns.
    LLM_MODEL: str = "gpt-4o-mini"
    LLM_FALLBACK_MODEL: str = "gemini-1.5-flash"
    LLM_MAX_TOKENS: int = 100
    LLM_TEMPERATURE: float = 0.72
    # Buyer emotional-state turn classifier (LiveKit emotion-turn endpoint).
    EMOTION_ASSESS_MODEL: str = "gpt-4o-mini"
    EMOTION_ASSESS_TIMEOUT_SEC: float = 1.2
    # Smaller window = faster LLM (less prompt to process each turn).
    LLM_HISTORY_WINDOW: int = 6  # last N messages kept in context (non-training)
    # Training compat WS: tighter window → faster chat completions each turn.
    TRAINING_LLM_HISTORY_WINDOW: int = 5

    # ── Barge-in ────────────────────────────────────────────────────────────
    BARGE_IN_ENABLED: bool = True
    # Longer grace = bot is less likely to cancel itself when the user is still finishing a word.
    # Slightly longer so the model is less likely to treat trailing syllables as a false barge-in.
    BARGE_IN_GRACE_MS: int = 520
    # After TTS, ignore mic briefly so speaker bleed doesn't steal the rep's next turn (training WS).
    # Slightly longer guard reduces false “user spoke” segments from speaker echo without large delay.
    VOICE_POST_TTS_MIC_IGNORE_SEC: float = 0.38

    # ── Perceived latency (artificial pauses only; STT/LLM/TTS unchanged) ───
    # Caps pre-LLM “thinking” delay from emotion + utterance shape (was multi-second on leads).
    VOICE_PRE_RESPONSE_DELAY_CAP_MS: int = 15
    VOICE_EXTRA_START_DELAY_CAP_MS: int = 5
    VOICE_BETWEEN_SENTENCE_PAUSE_CAP_MS: int = 0
    # When True, non-training voice applies call-phase min wait (600–1200ms) before LLM — feels slow / uneven.
    VOICE_ENABLE_PHASE_MIN_WAIT: bool = False

    # Training / compat WS — huge system prompts (e.g. Hatch digest) blow up LLM time-to-first-token.
    TRAINING_HATCH_DIGEST_MAX_CHARS: int = 800
    # Hard cap on combined system message for training voice (chars). Excess is truncated with a short note.
    TRAINING_SYSTEM_PROMPT_MAX_CHARS: int = 3800
    # When true, each completed bot turn sends WebSocket {type:"timing", data:{...}} for debugging in the browser console.
    VOICE_SEND_TIMING_TO_CLIENT: bool = False
    # Emit structured `voice.pipeline` logs (structlog) for STT → LLM → TTS debugging.
    VOICE_PIPELINE_LOG: bool = True
    # Emit turn.waterfall + rolling p50/p95, and turn.latency_summary (flat ms — easy to grep in uvicorn).
    VOICE_LATENCY_WATERFALL_ENABLED: bool = True

    # ── Turn-taking & responsiveness ─────────────────────────────────────────
    # Shorter trailing silence + earlier clause flush; prefer snappy over conservative.
    FAST_TURN_MODE: bool = True
    # Minimum training compat VAD silence (ms) floor when FAST_TURN_MODE is on.
    # Prevent over-aggressive turn splits that interrupt users mid-sentence.
    FAST_TURN_VAD_SILENCE_MS_FLOOR: int = 320
    # Earlier first TTS chunk: lower min/max chars for training clause flush.
    FAST_TURN_FLUSH_MIN_CHARS: int = 6
    FAST_TURN_FLUSH_MAX_CHARS: int = 32

    # ── Staged acknowledgment (realism + perceived responsiveness) ─────────
    # "prompt" = LLM-only lead-in (no extra TTS round-trip). "tts" = short template TTS before stream.
    STAGED_ACK_ENABLED: bool = True
    STAGED_ACK_MODE: Literal["prompt", "tts"] = "prompt"
    STAGED_ACK_MIN_TURNS_BETWEEN: int = 2
    STAGED_ACK_MAX_CHARS: int = 48

    # ── Emotion / persona realism ───────────────────────────────────────────
    EMOTION_STATE_MACHINE_V2: bool = True
    EMOTION_MIN_TURNS_BETWEEN_RANDOM_DRIFT: int = 4
    CUSTOMER_REALISM_LAYER_ENABLED: bool = True

    # ── LLM guards (anti-assistant, anti-monologue) ──────────────────────────
    VOICE_LLM_ANTI_PATTERN_GUARD: bool = True
    # Training compat WS: skip extra prompt layers + shorter system cap for faster replies.
    VOICE_LATENCY_OPTIMIZED: bool = True
    # Max chars for emotion/persona suffix appended before LLM (training + latency mode). 0 = no extra cap.
    VOICE_TRAINING_SUFFIX_MAX_CHARS: int = 1400

    # ── Barge-in & echo ─────────────────────────────────────────────────────
    AGGRESSIVE_BARGE_IN: bool = False
    # Extra VAD probability boost after post-TTS ignore window (softer than hard mute).
    PLAYBACK_AWARE_VAD: bool = True
    PLAYBACK_AWARE_VAD_EXTRA_SEC: float = 0.12
    PLAYBACK_AWARE_VAD_THRESHOLD_DELTA: float = 0.18
    # Optional; when True, can drop legitimate mic audio if it correlates with recent TTS — keep off unless echo is severe.
    ECHO_CORRELATION_FILTER: bool = False
    ECHO_CORRELATION_MIN_SAMPLES: int = 800
    ECHO_CORRELATION_THRESHOLD: float = 0.88

    model_config = {"env_file": ".env", "extra": "ignore"}


voice_settings = VoiceAgentSettings()
