"""
VAD Engine — Silero VAD + barge-in gate.

Rules:
- Load model ONCE at startup (singleton).
- Process frames in 30ms chunks (480 samples at 16kHz).
- Fire on_speech_start within 10ms of voice onset.
- Fire on_speech_end after VAD_SILENCE_MS of silence.
- Suppress false barge-in triggers during BARGE_IN_GRACE_MS window.
"""

import asyncio
import time
from typing import Callable, Dict, List, Optional

import numpy as np
import structlog

log = structlog.get_logger(__name__)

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
        vad_threshold: float = 0.45,
        silence_ms: int = 400,
        grace_ms: int = 150,
        max_utterance_sec: float = 55.0,
    ) -> None:
        self.session = session
        self.on_speech_start = on_speech_start
        self.on_speech_end = on_speech_end
        self.vad_threshold = vad_threshold
        self.silence_duration_ms = silence_ms
        self.grace_ms = grace_ms
        # Without this, very long monologues never see enough silence → STT never runs.
        self._max_utterance_samples = int(max_utterance_sec * self.SAMPLE_RATE)

        self._buffer: List[np.ndarray] = []  # accumulates speech frames
        self._is_speech = False
        self._silence_frames = 0
        self._silence_frames_needed = int(
            silence_ms / (self.FRAME_SAMPLES / self.SAMPLE_RATE * 1000)
        )

        # Load model (singleton)
        self._model, _ = _get_vad_model()

        try:
            import torch

            self._torch = torch
        except ImportError as exc:
            raise RuntimeError("torch is required for VAD") from exc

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

        is_voice = prob >= self.vad_threshold

        if is_voice:
            self._silence_frames = 0
            self._buffer.append(frame_int16.copy())

            if not self._is_speech:
                self._is_speech = True

                # ── barge-in gate ────────────────────────────────────────────
                if self.session.bot_speaking and not self._is_in_grace_window():
                    from voice.core.session import State

                    log.info(
                        "vad.barge_in",
                        session_id=self.session.session_id,
                        ts=time.monotonic(),
                    )
                    # Transition to BARGE_IN and cancel bot speech
                    self.session.transition(State.BARGE_IN)
                    await self.session.cancel_bot_speech()

                self.session.mark_speech_event()
                log.debug("vad.speech_start", session_id=self.session.session_id)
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
                    asyncio.create_task(self.on_speech_end(audio_np))

        else:
            if self._is_speech:
                self._silence_frames += 1
                self._buffer.append(frame_int16.copy())

                if self._silence_frames >= self._silence_frames_needed:
                    # Utterance complete
                    self._is_speech = False
                    audio_np = np.concatenate(self._buffer)
                    self._buffer = []
                    self._silence_frames = 0
                    log.debug(
                        "vad.speech_end",
                        session_id=self.session.session_id,
                        frames=len(audio_np),
                    )
                    asyncio.create_task(self.on_speech_end(audio_np))
