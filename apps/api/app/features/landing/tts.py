"""Shared Kokoro / OpenAI TTS for public landing audio."""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path

import httpx
from fastapi import HTTPException
from fastapi.responses import Response

from app.config import settings

logger = logging.getLogger(__name__)

_CACHE_DIR = Path("/tmp/salesnest-landing-tts")
_MEM: dict[str, bytes] = {}

KOKORO_VOICE = {
    # Clear, conversational US male — avoid flat/depressed delivery.
    "male": "am_michael",
    "female": "af_heart",
}
OPENAI_VOICE = {
    # Platform default male for informative/upbeat (onyx reads too heavy/monotone).
    "male": "echo",
    "female": "nova",
}


def cache_key(*parts: str) -> str:
    raw = "|".join(parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


async def synthesize_kokoro_mp3(text: str, voice: str) -> bytes:
    base = (getattr(settings, "COURSE_VIDEO_KOKORO_URL", None) or "").strip()
    if not base:
        raise HTTPException(status_code=503, detail="Kokoro TTS is not configured")
    url = base.rstrip("/") + "/v1/audio/speech"
    timeout = httpx.Timeout(8.0, connect=2.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(
            url,
            json={
                "model": "kokoro",
                "input": text,
                "voice": voice,
                "response_format": "mp3",
            },
        )
        r.raise_for_status()
        if not r.content:
            raise HTTPException(status_code=502, detail="Kokoro returned empty audio")
        return r.content


async def synthesize_openai_mp3(
    text: str,
    *,
    openai_voice: str = "echo",
    speed: float = 1.05,
    timeout: httpx.Timeout | None = None,
) -> bytes:
    api_key = (getattr(settings, "OPENAI_API_KEY", None) or "").strip()
    if not api_key or api_key in ("your_openai_key_here",):
        raise HTTPException(status_code=503, detail="No TTS backend available")
    async with httpx.AsyncClient(timeout=timeout or httpx.Timeout(20.0, connect=5.0)) as client:
        r = await client.post(
            "https://api.openai.com/v1/audio/speech",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "tts-1",
                "voice": openai_voice,
                "input": text,
                "response_format": "mp3",
                "speed": speed,
            },
        )
        r.raise_for_status()
        return r.content


async def landing_mp3(
    text: str, *, gender: str, cache_ns: str, skip_kokoro: bool = False
) -> Response:
    gender = "female" if gender == "female" else "male"
    # v4: echo/am_michael + condensed feature scripts — bust prior onyx caches.
    key = cache_key("v4", cache_ns, gender, text)
    cached = _MEM.get(key)
    if cached:
        return Response(
            content=cached,
            media_type="audio/mpeg",
            headers={"X-TTS-Cache": "memory", "Cache-Control": "public, max-age=86400"},
        )

    disk = _CACHE_DIR / f"{key}.mp3"
    if disk.is_file():
        data = disk.read_bytes()
        _MEM[key] = data
        return Response(
            content=data,
            media_type="audio/mpeg",
            headers={"X-TTS-Cache": "disk", "Cache-Control": "public, max-age=86400"},
        )

    source = "openai"
    if skip_kokoro:
        data = await synthesize_openai_mp3(
            text,
            openai_voice=OPENAI_VOICE[gender],
            speed=1.05,
            timeout=httpx.Timeout(12.0, connect=3.0),
        )
    else:
        source = "kokoro"
        try:
            data = await synthesize_kokoro_mp3(text, KOKORO_VOICE[gender])
        except Exception:
            logger.warning("Kokoro landing TTS unavailable, using OpenAI")
            source = "openai"
            data = await synthesize_openai_mp3(text, openai_voice=OPENAI_VOICE[gender])

    _MEM[key] = data
    try:
        _CACHE_DIR.mkdir(parents=True, exist_ok=True)
        disk.write_bytes(data)
    except OSError:
        logger.warning("Could not persist landing TTS cache to %s", disk)

    return Response(
        content=data,
        media_type="audio/mpeg",
        headers={
            "X-TTS-Cache": f"miss-{source}",
            "Cache-Control": "public, max-age=86400",
        },
    )
