"""Lightweight PCM preprocessing (stdlib only — array + math)."""

from __future__ import annotations

import array
import math
from typing import Final

_INT16_MAX: Final[float] = 32768.0


class AudioPreprocessor:
    """
    RMS / noise gate on linear PCM int16 frames before VAD.
    """

    def __init__(self, sample_rate: int = 16_000) -> None:
        self.sample_rate = sample_rate

    def compute_rms_dbfs(self, pcm_bytes: bytes) -> float:
        """RMS energy in dBFS for an int16 mono PCM chunk."""
        if not pcm_bytes or len(pcm_bytes) < 2:
            return -100.0
        samples = array.array("h")
        samples.frombytes(pcm_bytes[: len(pcm_bytes) - (len(pcm_bytes) % 2)])
        if not samples:
            return -100.0
        acc = 0.0
        for s in samples:
            acc += float(s) * float(s)
        rms = math.sqrt(acc / len(samples)) + 1e-12
        return float(20.0 * math.log10(rms / _INT16_MAX))

    def is_speech_energy(self, pcm_bytes: bytes, threshold_dbfs: float = -38.0) -> bool:
        return self.compute_rms_dbfs(pcm_bytes) > threshold_dbfs

    def apply_noise_gate(self, pcm_bytes: bytes, threshold_dbfs: float = -38.0) -> bytes:
        """Return original PCM if above threshold, else zeroed bytes of same length."""
        if self.is_speech_energy(pcm_bytes, threshold_dbfs):
            return pcm_bytes
        return bytes(len(pcm_bytes))
