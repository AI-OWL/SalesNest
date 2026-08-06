"""Kokoro TTS adapter — one WAV per scene."""

from __future__ import annotations

import logging
import wave
from pathlib import Path
from typing import Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


def _write_silent_wav(path: Path, duration_seconds: float, sample_rate: int = 24000) -> None:
    """Deterministic fallback when Kokoro is not configured (keeps pipeline green locally)."""
    n_frames = max(1, int(duration_seconds * sample_rate))
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * n_frames)


def estimate_speech_seconds(text: str, wpm: float = 150.0) -> float:
    words = max(1, len(text.split()))
    return max(3.0, min(40.0, (words / wpm) * 60.0))


def wav_duration_seconds(path: Path) -> float:
    with wave.open(str(path), "r") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate() or 1
        return frames / float(rate)


async def synthesize_scene_wav(
    narration: str,
    out_path: Path,
    *,
    voice: Optional[str] = None,
    duration_hint: Optional[float] = None,
) -> float:
    """
    Call self-hosted Kokoro if COURSE_VIDEO_KOKORO_URL is set.
    Otherwise write a silent WAV sized to the narration estimate
    so Remotion / ffmpeg still get real files.
    """
    out_path = Path(out_path)
    base = (getattr(settings, "COURSE_VIDEO_KOKORO_URL", None) or "").strip()
    if not base:
        seconds = duration_hint or estimate_speech_seconds(narration)
        _write_silent_wav(out_path, seconds)
        logger.warning(
            "COURSE_VIDEO_KOKORO_URL unset — wrote silent placeholder %s (%.1fs)",
            out_path.name,
            seconds,
        )
        return seconds

    url = base.rstrip("/") + "/v1/audio/speech"
    payload = {
        "model": "kokoro",
        "input": narration,
        "voice": voice or getattr(settings, "COURSE_VIDEO_KOKORO_VOICE", "af_heart"),
        "response_format": "wav",
    }
    timeout = float(getattr(settings, "COURSE_VIDEO_KOKORO_TIMEOUT_SECONDS", 120) or 120)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(url, json=payload)
        r.raise_for_status()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(r.content)
    return wav_duration_seconds(out_path)
