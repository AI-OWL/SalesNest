"""
Optional echo suppression: correlate incoming mic PCM with recently played bot audio.

Disabled by default (ECHO_CORRELATION_FILTER=false). When enabled, reduces false
user transcripts from speaker bleed without extending hard post-TTS mute as much.
"""

from __future__ import annotations

from typing import Any, Optional

import numpy as np

from app.voice.config import voice_settings


def append_bot_audio(session: Any, pcm_chunk: bytes) -> None:
    """Append sent TTS bytes to a rolling int16 ring (16 kHz)."""
    if not voice_settings.ECHO_CORRELATION_FILTER:
        return
    max_bytes = 48000 * 2  # ~1.5s at 16kHz mono int16
    buf: Optional[bytearray] = getattr(session, "_echo_bot_pcm_ring", None)
    if buf is None:
        buf = bytearray()
        session._echo_bot_pcm_ring = buf  # type: ignore[attr-defined]
    buf.extend(pcm_chunk)
    if len(buf) > max_bytes:
        del buf[: len(buf) - max_bytes]


def correlation_with_tail(mic_int16: np.ndarray, ring: bytearray) -> float:
    """Normalized dot product of mic frame with the overlapping tail of bot audio."""
    n = len(mic_int16)
    min_s = int(voice_settings.ECHO_CORRELATION_MIN_SAMPLES)
    if n < min_s or len(ring) < n * 2:
        return 0.0
    tail = np.frombuffer(bytes(ring[-n * 2 :]), dtype=np.int16)
    if tail.size != n:
        return 0.0
    a = mic_int16.astype(np.float64)
    b = tail.astype(np.float64)
    na = np.linalg.norm(a)
    nb = np.linalg.norm(b)
    if na < 1e-6 or nb < 1e-6:
        return 0.0
    return float(np.dot(a, b) / (na * nb))


def should_drop_as_echo(session: Any, pcm_int16: np.ndarray) -> bool:
    if not voice_settings.ECHO_CORRELATION_FILTER:
        return False
    ring: Optional[bytearray] = getattr(session, "_echo_bot_pcm_ring", None)
    if not ring or len(ring) < 400:
        return False
    c = correlation_with_tail(pcm_int16, ring)
    return c >= float(voice_settings.ECHO_CORRELATION_THRESHOLD)
