"""Kokoro TTS adapter — one WAV per scene."""

from __future__ import annotations

import logging
import shutil
import subprocess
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


def _pad_wav_silence(path: Path, pad_seconds: float = 1.15, sample_rate: int = 24000) -> None:
    """Append a short pause so learners can absorb the beat before the next scene."""
    if pad_seconds <= 0 or not path.is_file():
        return
    tmp = path.with_suffix(".padded.wav")
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(path),
                "-af",
                f"apad=pad_dur={pad_seconds:.2f}",
                "-ac",
                "1",
                "-ar",
                str(sample_rate),
                str(tmp),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        tmp.replace(path)
    except (OSError, subprocess.CalledProcessError) as exc:
        logger.warning("Could not pad WAV silence for %s: %s", path.name, exc)
        if tmp.exists():
            tmp.unlink(missing_ok=True)


def _try_macos_say(narration: str, out_path: Path) -> Optional[float]:
    """Local Mac TTS when Kokoro is unset — mid pace for training comprehension."""
    if not shutil.which("say") or not shutil.which("ffmpeg"):
        return None
    out_path.parent.mkdir(parents=True, exist_ok=True)
    aiff = out_path.with_suffix(".aiff")
    # ~145 wpm speaking rate (default is often ~175+ and feels rushed for training)
    rate = int(getattr(settings, "COURSE_VIDEO_SAY_RATE", 145) or 145)
    try:
        subprocess.run(
            ["say", "-r", str(rate), "-o", str(aiff), narration],
            check=True,
            capture_output=True,
            text=True,
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(aiff),
                "-ac",
                "1",
                "-ar",
                "24000",
                str(out_path),
            ],
            check=True,
            capture_output=True,
            text=True,
        )
        _pad_wav_silence(out_path, pad_seconds=1.2)
        return wav_duration_seconds(out_path)
    except (OSError, subprocess.CalledProcessError) as exc:
        logger.warning("macOS say TTS failed: %s", exc)
        return None
    finally:
        if aiff.exists():
            aiff.unlink(missing_ok=True)


def estimate_speech_seconds(text: str, wpm: float = 130.0) -> float:
    """Mid-pace estimate for silent fallback and planning."""
    words = max(1, len(text.split()))
    return max(5.0, min(90.0, (words / wpm) * 60.0 + 1.2))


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
    Otherwise try macOS `say`, then silent WAV sized to the narration estimate
    so Remotion / ffmpeg still get real files.
    """
    out_path = Path(out_path)
    base = (getattr(settings, "COURSE_VIDEO_KOKORO_URL", None) or "").strip()
    if not base:
        spoken = _try_macos_say(narration, out_path)
        if spoken is not None:
            logger.info("COURSE_VIDEO_KOKORO_URL unset — used macOS say for %s", out_path.name)
            return spoken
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
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.post(url, json=payload)
            r.raise_for_status()
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(r.content)
        _pad_wav_silence(out_path, pad_seconds=1.2)
        return wav_duration_seconds(out_path)
    except Exception as exc:
        logger.warning(
            "Kokoro unreachable (%s) — falling back to local TTS for %s", exc, out_path.name
        )
        spoken = _try_macos_say(narration, out_path)
        if spoken is not None:
            return spoken
        seconds = duration_hint or estimate_speech_seconds(narration)
        _write_silent_wav(out_path, seconds)
        return seconds
