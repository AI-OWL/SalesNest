"""
TTS Engine — Provider-agnostic streaming TTS.

Providers:
  - openai: tts-1-hd streaming PCM (primary)
  - coqui:  XTTS-v2 local (optional)

Features:
  - Sentence-level streaming (first audio < 450ms)
  - Response start delay (personality-driven thinking pause)
  - BARGE_IN check on every chunk
  - ±3% rate variation per sentence (prevents monotone rhythm)
"""

import asyncio
import io
import random
import time
from typing import Any, Optional

import numpy as np
import structlog

from voice.config import voice_settings

log = structlog.get_logger(__name__)

# ── Coqui singleton ───────────────────────────────────────────────────────────
_coqui_model = None
_executor = None


def _get_executor():
    global _executor
    import concurrent.futures

    if _executor is None:
        _executor = concurrent.futures.ThreadPoolExecutor(max_workers=2)
    return _executor


async def preload_coqui_model() -> None:
    global _coqui_model
    try:
        from TTS.api import TTS

        loop = asyncio.get_event_loop()
        _coqui_model = await loop.run_in_executor(
            _get_executor(),
            lambda: TTS("tts_models/multilingual/multi-dataset/xtts_v2"),
        )
        log.info("tts.coqui_loaded")
    except Exception as exc:
        log.warning("tts.coqui_load_failed", error=str(exc))


# ── Speed factor helper ────────────────────────────────────────────────────────


def _derive_speed_factor(voice_params: dict, variation: float = 0.0) -> float:
    """
    Convert SSML-style speech_rate string (e.g. '115%') to OpenAI speed float (0.85-1.15).
    variation: ±fraction for per-sentence randomisation.
    """
    rate_str = voice_params.get("speech_rate", "100%")
    try:
        pct = float(rate_str.replace("%", "").strip())
    except ValueError:
        pct = 100.0
    # Slightly slower bias → less rushed / robotic on phone
    speed = max(0.82, min(1.08, (pct / 100.0) * 0.94))
    # Apply ±variation
    speed += random.uniform(-variation, variation)
    return round(max(0.75, min(1.25, speed)), 3)


# ── OpenAI TTS ────────────────────────────────────────────────────────────────


async def _stream_openai_tts(
    text: str,
    session,
    variation: float = 0.01,
) -> None:
    """Stream PCM audio to WebSocket from OpenAI TTS."""
    import openai

    from voice.core.session import State

    if not text.strip():
        return

    client = openai.AsyncOpenAI(api_key=voice_settings.OPENAI_API_KEY)
    voice_name = session.voice_params.get("openai_voice") or voice_settings.TTS_OPENAI_DEFAULT_VOICE
    speed = _derive_speed_factor(session.voice_params, variation)

    t0 = time.monotonic()
    first_chunk_logged = False
    chars = len(text)

    model = (voice_settings.TTS_OPENAI_MODEL or "tts-1-hd").strip()
    inst = (getattr(voice_settings, "TTS_NATURAL_INSTRUCTIONS", None) or "").strip()
    use_mini = model.lower().startswith("gpt-4o") and bool(inst)

    async def _stream(model_id: str, **extra) -> None:
        nonlocal first_chunk_logged
        async with client.audio.speech.with_streaming_response.create(
            model=model_id,
            voice=voice_name,
            input=text,
            response_format="pcm",
            **extra,
        ) as resp:
            async for chunk in resp.iter_bytes(chunk_size=8192):
                if session.state in (State.BARGE_IN, State.ENDED):
                    return
                if not first_chunk_logged:
                    first_audio_ms = int((time.monotonic() - t0) * 1000)
                    log.info(
                        "turn.tts",
                        provider="openai",
                        first_audio_ms=first_audio_ms,
                        chars=chars,
                        session_id=session.session_id,
                    )
                    first_chunk_logged = True
                try:
                    await session.ws.send_bytes(chunk)
                except Exception:
                    return

    try:
        if use_mini:
            try:
                await _stream(model, instructions=inst)
            except Exception as exc:
                log.warning(
                    "tts.mini_fallback_hd",
                    error=str(exc)[:200],
                    session_id=session.session_id,
                )
                first_chunk_logged = False
                await _stream("tts-1-hd", speed=speed)
        else:
            await _stream(model, speed=speed)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        log.error("error.tts", provider="openai", error=str(exc), session_id=session.session_id)


# ── Coqui TTS ────────────────────────────────────────────────────────────────


async def _stream_coqui_tts(text: str, session) -> None:
    """Run Coqui XTTS-v2 in thread pool, then send PCM."""
    from voice.core.session import State

    global _coqui_model
    if _coqui_model is None:
        log.warning("tts.coqui_not_loaded_fallback_openai")
        await _stream_openai_tts(text, session)
        return

    speaker_wav = session.voice_params.get("coqui_speaker", "")
    loop = asyncio.get_event_loop()
    t0 = time.monotonic()
    try:
        wav = await loop.run_in_executor(
            _get_executor(),
            lambda: _coqui_model.tts(
                text=text,
                speaker_wav=speaker_wav if speaker_wav else None,
                language="en",
                split_sentences=True,
            ),
        )
    except Exception as exc:
        log.error("error.tts", provider="coqui", error=str(exc), session_id=session.session_id)
        return

    if session.state in (State.BARGE_IN, State.ENDED):
        return

    wav_np = np.array(wav, dtype=np.float32)
    pcm_int16 = (wav_np * 32767).astype(np.int16)
    pcm_bytes = pcm_int16.tobytes()

    first_audio_ms = int((time.monotonic() - t0) * 1000)
    log.info(
        "turn.tts", provider="coqui", first_audio_ms=first_audio_ms, session_id=session.session_id
    )

    chunk_size = 4096
    for i in range(0, len(pcm_bytes), chunk_size):
        if session.state in (State.BARGE_IN, State.ENDED):
            return
        try:
            await session.ws.send_bytes(pcm_bytes[i : i + chunk_size])
        except Exception:
            return


# ── Public API ────────────────────────────────────────────────────────────────


class TTSEngine:
    """Provider-agnostic TTS streamer."""

    def __init__(self, provider: str = "openai") -> None:
        self.provider = provider

    async def stream_sentence(self, text: str, session) -> None:
        """
        Stream one sentence of TTS audio to the session WebSocket.
        Checks BARGE_IN on each chunk.
        """
        if self.provider == "coqui":
            await _stream_coqui_tts(text, session)
        else:
            await _stream_openai_tts(text, session, variation=0.03)
