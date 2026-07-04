"""
TTS Engine — Provider-agnostic streaming TTS.

Providers:
  - openai: tts-1-hd streaming PCM (primary)
  - coqui:  XTTS-v2 local (optional)

Features:
  - Sentence-level streaming (first audio as soon as the model returns PCM)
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

from app.voice.audio.echo_guard import append_bot_audio
from app.voice.config import voice_settings
from app.voice.core.latency_metrics import record_tts_first_audio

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


def _derive_speed_factor(
    voice_params: dict, variation: float = 0.0, session: Optional[Any] = None
) -> float:
    """
    Convert SSML-style speech_rate string (e.g. '115%') to OpenAI speed float (0.85-1.15).
    variation: ±fraction for per-sentence randomisation.
    """
    rate_str = voice_params.get("speech_rate", "100%")
    try:
        pct = float(rate_str.replace("%", "").strip())
    except ValueError:
        pct = 100.0
    # Training WS: slightly higher bias so delivery does not sound sluggish / flat vs 0.94 elsewhere.
    bias = 0.97 if session is not None and getattr(session, "_compat_training_ws", False) else 0.94
    speed = max(0.82, min(1.08, (pct / 100.0) * bias))
    # Apply ±variation
    speed += random.uniform(-variation, variation)
    return round(max(0.75, min(1.25, speed)), 3)


# ── OpenAI TTS ────────────────────────────────────────────────────────────────


async def _stream_openai_tts(
    text: str,
    session,
    variation: float = 0.01,
    sentence_index: Optional[int] = None,
) -> None:
    """Stream PCM audio to WebSocket from OpenAI TTS."""
    from app.voice.core.openai_client import get_async_openai_client
    from app.voice.core.session import State

    if not text.strip():
        return

    client = get_async_openai_client()
    voice_name = session.voice_params.get("openai_voice") or voice_settings.TTS_OPENAI_DEFAULT_VOICE
    speed = _derive_speed_factor(session.voice_params, variation, session)

    t0 = time.monotonic()
    first_chunk_logged = False
    chars = len(text)

    model = (voice_settings.TTS_OPENAI_MODEL or "tts-1-hd").strip()
    if getattr(session, "_compat_training_ws", False):
        tm = str(getattr(voice_settings, "TTS_TRAINING_OPENAI_MODEL", "") or "").strip()
        if tm:
            model = tm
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
            async for chunk in resp.iter_bytes(chunk_size=4096):
                if session.state in (State.BARGE_IN, State.ENDED):
                    return
                try:
                    append_bot_audio(session, chunk)
                    await session.ws.send_bytes(chunk)
                except Exception:
                    return
                if not first_chunk_logged:
                    first_audio_ms = int((time.monotonic() - t0) * 1000)
                    log.info(
                        "turn.tts",
                        provider="openai",
                        model=model_id,
                        first_audio_ms=first_audio_ms,
                        chars=chars,
                        session_id=session.session_id,
                        sentence_index=sentence_index,
                    )
                    if sentence_index is not None:
                        record_tts_first_audio(
                            session,
                            sentence_index=sentence_index,
                            first_audio_ms=first_audio_ms,
                            model_id=model_id,
                            chars=chars,
                        )
                    _t0_utt = getattr(session, "_voice_handle_perf_t0", None)
                    if _t0_utt is not None and not getattr(
                        session, "_voice_timing_tts_logged", False
                    ):
                        elapsed_ms = int((time.perf_counter() - _t0_utt) * 1000)
                        log.info(
                            "timing.tts_first_chunk",
                            session_id=session.session_id,
                            elapsed_ms=elapsed_ms,
                        )
                        print(
                            f"[timing.tts_first_chunk] session_id={session.session_id} "
                            f"elapsed_ms={elapsed_ms}"
                        )
                        session._voice_timing_tts_logged = True  # type: ignore[attr-defined]
                    first_chunk_logged = True

    stream_timeout = max(
        4.0, float(getattr(voice_settings, "TTS_STREAM_TIMEOUT_SEC", 14.0) or 14.0)
    )

    async def _stream_with_timeout(model_id: str, **extra) -> None:
        await asyncio.wait_for(_stream(model_id, **extra), timeout=stream_timeout)

    try:
        if use_mini:
            try:
                await _stream_with_timeout(model, instructions=inst)
            except Exception as exc:
                log.warning(
                    "tts.mini_fallback_hd",
                    error=str(exc)[:200],
                    session_id=session.session_id,
                )
                first_chunk_logged = False
                await _stream_with_timeout("tts-1", speed=speed)
        else:
            try:
                await _stream_with_timeout(model, speed=speed)
            except asyncio.TimeoutError:
                if model != "tts-1":
                    log.warning(
                        "tts.timeout_fallback_tts1",
                        model=model,
                        timeout_sec=stream_timeout,
                        session_id=session.session_id,
                    )
                    first_chunk_logged = False
                    await _stream_with_timeout("tts-1", speed=speed)
                else:
                    raise
    except asyncio.CancelledError:
        raise
    except asyncio.TimeoutError as exc:
        log.error(
            "error.tts_timeout",
            provider="openai",
            model=model,
            timeout_sec=stream_timeout,
            error=str(exc),
            session_id=session.session_id,
        )
    except Exception as exc:
        log.error("error.tts", provider="openai", error=str(exc), session_id=session.session_id)


# ── Coqui TTS ────────────────────────────────────────────────────────────────


async def _stream_coqui_tts(text: str, session, sentence_index: Optional[int] = None) -> None:
    """Run Coqui XTTS-v2 in thread pool, then send PCM."""
    from app.voice.core.session import State

    global _coqui_model
    if _coqui_model is None:
        log.warning("tts.coqui_not_loaded_fallback_openai")
        await _stream_openai_tts(text, session, sentence_index=sentence_index)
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
        "turn.tts",
        provider="coqui",
        first_audio_ms=first_audio_ms,
        session_id=session.session_id,
        sentence_index=sentence_index,
    )
    if sentence_index is not None:
        record_tts_first_audio(
            session,
            sentence_index=sentence_index,
            first_audio_ms=first_audio_ms,
            model_id="coqui-xtts",
            chars=len(text),
        )

    chunk_size = 4096
    _coqui_first = True
    for i in range(0, len(pcm_bytes), chunk_size):
        if session.state in (State.BARGE_IN, State.ENDED):
            return
        try:
            append_bot_audio(session, pcm_bytes[i : i + chunk_size])
            await session.ws.send_bytes(pcm_bytes[i : i + chunk_size])
        except Exception:
            return
        if _coqui_first:
            _coqui_first = False
            _t0_utt = getattr(session, "_voice_handle_perf_t0", None)
            if _t0_utt is not None and not getattr(session, "_voice_timing_tts_logged", False):
                elapsed_ms = int((time.perf_counter() - _t0_utt) * 1000)
                log.info(
                    "timing.tts_first_chunk",
                    session_id=session.session_id,
                    elapsed_ms=elapsed_ms,
                )
                print(
                    f"[timing.tts_first_chunk] session_id={session.session_id} "
                    f"elapsed_ms={elapsed_ms}"
                )
                session._voice_timing_tts_logged = True  # type: ignore[attr-defined]


# ── Public API ────────────────────────────────────────────────────────────────


class TTSEngine:
    """Provider-agnostic TTS streamer."""

    def __init__(self, provider: str = "openai") -> None:
        self.provider = provider

    async def stream_sentence(
        self,
        text: str,
        session,
        sentence_index: Optional[int] = None,
    ) -> None:
        """
        Stream one sentence of TTS audio to the session WebSocket.
        Checks BARGE_IN on each chunk.
        """
        if self.provider == "coqui":
            await _stream_coqui_tts(text, session, sentence_index=sentence_index)
        else:
            await _stream_openai_tts(text, session, variation=0.03, sentence_index=sentence_index)
