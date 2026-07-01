"""
VAD Engine — Silero VAD + barge-in gate.

Rules:
- Load model ONCE at startup (singleton).
- Process frames in 30ms chunks (480 samples at 16kHz).
- Fire on_speech_start within 10ms of voice onset.
- Fire on_speech_end after configured trailing silence.
- Suppress false barge-in triggers during BARGE_IN_GRACE_MS window.
"""

import asyncio
import time
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional

import numpy as np
import structlog

from app.voice.config import voice_settings
from app.voice.core.latency_metrics import (
    wf_mark_barge_in,
    wf_mark_vad_speech_end,
    wf_mark_vad_speech_start,
)

log = structlog.get_logger(__name__)


@dataclass
class VADConfig:
    """Tunable VAD parameters (defaults from voice_settings)."""

    threshold: float = voice_settings.VAD_THRESHOLD
    silence_ms: int = voice_settings.VAD_SILENCE_MS
    grace_ms: int = voice_settings.BARGE_IN_GRACE_MS
    max_utterance_sec: float = voice_settings.VAD_MAX_UTTERANCE_SEC
    min_utterance_ms: int = voice_settings.VAD_MIN_UTTERANCE_MS
    energy_floor_dbfs: float = voice_settings.VAD_ENERGY_FLOOR_DBFS


def _pcm_rms_dbfs(pcm_int16: np.ndarray) -> float:
    if pcm_int16.size == 0:
        return -120.0
    f = pcm_int16.astype(np.float32) / 32768.0
    rms = float(np.sqrt(float(np.mean(f * f))) + 1e-12)
    return float(20.0 * np.log10(rms))


# ── Singleton model ───────────────────────────────────────────────────────────
_vad_model = None
_vad_utils = None


def _get_vad_model():
    """Lazy-load Silero VAD model (loaded once per process)."""
    global _vad_model, _vad_utils
    if _vad_model is None:
        try:
            import torch

            model, utils = torch.hub.load(
                repo_or_dir="snakers4/silero-vad",
                model="silero_vad",
                force_reload=False,
                onnx=False,
                trust_repo=True,
            )
            _vad_model = model
            _vad_utils = utils
            log.info("vad.model_loaded")
        except Exception as exc:
            log.error("vad.model_load_failed", error=str(exc))
            raise RuntimeError(f"VAD model failed to load — cannot start: {exc}") from exc
    return _vad_model, _vad_utils


async def preload_vad_model() -> None:
    """Pre-warm the VAD model at application startup."""
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, _get_vad_model)
    log.info("vad.preloaded")


# ── Per-session VAD state ─────────────────────────────────────────────────────


class VADEngine:
    """
    One VADEngine instance per voice session.
    Shared model, per-session state.
    """

    SAMPLE_RATE = 16_000
    FRAME_SAMPLES = 512  # ~32ms at 16kHz (must be 256 or 512 for Silero)

    def __init__(
        self,
        session,  # ConversationSession (avoids circular import)
        on_speech_start: Callable,  # async callable
        on_speech_end: Callable,  # async callable (audio_np: np.ndarray)
        vad_threshold: Optional[float] = None,
        silence_ms: Optional[int] = None,
        grace_ms: Optional[int] = None,
        max_utterance_sec: Optional[float] = None,
        config: Optional[VADConfig] = None,
    ) -> None:
        cfg = config or VADConfig()
        if vad_threshold is not None:
            cfg.threshold = vad_threshold
        if silence_ms is not None:
            cfg.silence_ms = silence_ms
        if grace_ms is not None:
            cfg.grace_ms = grace_ms
        if max_utterance_sec is not None:
            cfg.max_utterance_sec = max_utterance_sec

        self.session = session
        self.on_speech_start = on_speech_start
        self.on_speech_end = on_speech_end
        self._config = cfg
        self.vad_threshold = cfg.threshold
        self.silence_duration_ms = cfg.silence_ms
        self.grace_ms = cfg.grace_ms
        # Without this, very long monologues never see enough silence → STT never runs.
        self._max_utterance_samples = int(cfg.max_utterance_sec * self.SAMPLE_RATE)
        self._min_utterance_samples = max(
            int(self.SAMPLE_RATE * (cfg.min_utterance_ms / 1000.0)), self.FRAME_SAMPLES
        )
        self._energy_floor_dbfs = float(cfg.energy_floor_dbfs)

        self._buffer: List[np.ndarray] = []  # accumulates speech frames
        self._is_speech = False
        self._silence_frames = 0
        self._silence_frames_needed = int(
            cfg.silence_ms / (self.FRAME_SAMPLES / self.SAMPLE_RATE * 1000)
        )
        self._last_chunk_mono = time.monotonic()
        # If client chunking pauses while speech is active, force-finalize to avoid
        # "stuck listening" turns waiting forever for trailing silence frames.
        self._idle_flush_ms = max(260, int(cfg.silence_ms * 0.9))
        self._idle_flush_task: Optional[asyncio.Task] = None

        # Load model (singleton)
        self._model, _ = _get_vad_model()

        try:
            import torch

            self._torch = torch
        except ImportError as exc:
            raise RuntimeError("torch is required for VAD") from exc
        self._idle_flush_task = asyncio.create_task(self._idle_flush_watchdog())

    async def _idle_flush_watchdog(self) -> None:
        from app.voice.core.session import State

        try:
            while self.session.state not in (State.ENDED, State.CLOSING):
                await asyncio.sleep(0.08)
                if not self._is_speech or not self._buffer:
                    continue
                idle_ms = (time.monotonic() - self._last_chunk_mono) * 1000.0
                if idle_ms < float(self._idle_flush_ms):
                    continue
                audio_np = np.concatenate(self._buffer)
                self._buffer = []
                self._is_speech = False
                self._silence_frames = 0
                log.info(
                    "vad.speech_end_idle_flush",
                    session_id=self.session.session_id,
                    frames=len(audio_np),
                    idle_ms=round(idle_ms, 1),
                    flush_ms=self._idle_flush_ms,
                )
                try:
                    wf_mark_vad_speech_end(self.session)
                except Exception:
                    pass
                self._finalize_utterance(audio_np)
        except asyncio.CancelledError:
            return

    def _is_in_grace_window(self) -> bool:
        """Return True if we're within the barge-in grace period."""
        if not self.session.bot_speaking:
            return False
        if not self.session.barge_in_grace:
            return False
        elapsed_ms = (time.monotonic() - self.session.bot_speech_start_ts) * 1000
        return elapsed_ms < self.grace_ms

    async def process_chunk(self, pcm_bytes: bytes) -> None:
        """
        Accept raw int16 PCM bytes, run VAD, fire callbacks.
        Called from the WebSocket receive loop — must be fast.
        """
        if len(pcm_bytes) < 2:
            return
        self._last_chunk_mono = time.monotonic()

        # Convert int16 → float32 normalised
        pcm_int16 = np.frombuffer(pcm_bytes, dtype=np.int16)
        pcm_f32 = pcm_int16.astype(np.float32) / 32768.0

        # Process in fixed-size frames
        for start in range(0, len(pcm_f32) - self.FRAME_SAMPLES + 1, self.FRAME_SAMPLES):
            frame = pcm_f32[start : start + self.FRAME_SAMPLES]
            await self._process_frame(frame, pcm_int16[start : start + self.FRAME_SAMPLES])

    async def _process_frame(self, frame_f32: np.ndarray, frame_int16: np.ndarray) -> None:
        tensor = self._torch.from_numpy(frame_f32).unsqueeze(0)
        with self._torch.no_grad():
            prob = self._model(tensor, self.SAMPLE_RATE).item()

        effective_threshold = float(self.vad_threshold)
        if getattr(voice_settings, "PLAYBACK_AWARE_VAD", False):
            pact = float(getattr(self.session, "_playback_aware_until", 0.0) or 0.0)
            if pact > time.monotonic():
                effective_threshold += float(
                    getattr(voice_settings, "PLAYBACK_AWARE_VAD_THRESHOLD_DELTA", 0.07) or 0.07
                )
        if self.session.bot_speaking and not self._is_in_grace_window():
            # Stricter while the bot is audible — speaker bleed is often misread as user speech / barge-in.
            phase_boost = 0.0
            if getattr(self.session, "_compat_training_ws", False):
                try:
                    from app.voice.conversation_phase import get_phase_config

                    elapsed = time.monotonic() - self.session.session_start_ts
                    phase_boost = float(get_phase_config(elapsed).barge_in_extra_threshold)
                except Exception:
                    phase_boost = 0.0
            effective_threshold = min(0.97, effective_threshold + 0.14 + phase_boost)

        is_voice = prob >= effective_threshold

        if is_voice:
            self._silence_frames = 0
            self._buffer.append(frame_int16.copy())

            if not self._is_speech:
                self._is_speech = True

                # ── barge-in gate ────────────────────────────────────────────
                if self.session.bot_speaking and not self._is_in_grace_window():
                    from app.voice.core.session import State

                    log.info(
                        "vad.barge_in",
                        session_id=self.session.session_id,
                        ts=time.monotonic(),
                    )
                    try:
                        wf_mark_barge_in(self.session)
                    except Exception:
                        pass
                    # Transition to BARGE_IN and cancel bot speech
                    self.session.transition(State.BARGE_IN)
                    await self.session.cancel_bot_speech()

                self.session.mark_speech_event()
                log.debug("vad.speech_start", session_id=self.session.session_id)
                try:
                    wf_mark_vad_speech_start(self.session)
                except Exception:
                    pass
                asyncio.create_task(self.on_speech_start())

            # Long continuous speech without silence: flush so STT/LLM can respond.
            if self._is_speech:
                total_samples = sum(len(x) for x in self._buffer)
                if total_samples >= self._max_utterance_samples:
                    audio_np = np.concatenate(self._buffer)
                    self._buffer = []
                    self._is_speech = False
                    self._silence_frames = 0
                    log.info(
                        "vad.max_utterance_split",
                        session_id=self.session.session_id,
                        samples=len(audio_np),
                    )
                    try:
                        wf_mark_vad_speech_end(self.session)
                    except Exception:
                        pass
                    self._finalize_utterance(audio_np)

        else:
            if self._is_speech:
                self._silence_frames += 1
                self._buffer.append(frame_int16.copy())

                if self._silence_frames >= self._silence_frames_needed:
                    # Utterance complete
                    self._is_speech = False
                    # Remove most trailing silence frames before STT/energy checks.
                    keep_tail_frames = 2
                    drop_frames = max(0, self._silence_frames - keep_tail_frames)
                    frames = (
                        self._buffer[:-drop_frames]
                        if 0 < drop_frames < len(self._buffer)
                        else self._buffer
                    )
                    audio_np = np.concatenate(frames)
                    self._buffer = []
                    self._silence_frames = 0
                    log.debug(
                        "vad.speech_end",
                        session_id=self.session.session_id,
                        frames=len(audio_np),
                    )
                    try:
                        wf_mark_vad_speech_end(self.session)
                    except Exception:
                        pass
                    self._finalize_utterance(audio_np)

    def _finalize_utterance(self, audio_np: np.ndarray) -> None:
        db = _pcm_rms_dbfs(audio_np)
        if db < self._energy_floor_dbfs:
            log.debug(
                "vad.reject_low_energy",
                session_id=self.session.session_id,
                dbfs=round(db, 2),
                floor=self._energy_floor_dbfs,
            )
            return
        if len(audio_np) < self._min_utterance_samples:
            log.debug(
                "vad.reject_short_utterance",
                session_id=self.session.session_id,
                samples=len(audio_np),
                min_samples=self._min_utterance_samples,
            )
            return
        asyncio.create_task(self.on_speech_end(audio_np))
