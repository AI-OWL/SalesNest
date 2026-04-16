"""
STT Client — Deepgram streaming with OpenAI Whisper fallback.

Deepgram params:
  model: nova-2, smart_format, interim_results, utterance_end_ms=800
  encoding: linear16, sample_rate: 16000, channels: 1

Fallback: openai.audio.transcriptions (whisper-1) when Deepgram fails.
"""

import asyncio
import io
import struct
import time
from typing import Any, Dict, Optional

import numpy as np
import structlog

from voice.config import voice_settings
from voice.pipeline_log import voice_pipeline

log = structlog.get_logger(__name__)


class STTException(Exception):
    pass


class STTResult:
    __slots__ = (
        "transcript",
        "confidence",
        "words",
        "duration_ms",
        "language",
        "http_ttfb_ms",
        "provider",
    )

    def __init__(
        self,
        transcript: str,
        confidence: float,
        words: list,
        duration_ms: int,
        language: str = "en",
        http_ttfb_ms: Optional[int] = None,
        provider: str = "unknown",
    ) -> None:
        self.transcript = transcript
        self.confidence = confidence
        self.words = words
        self.duration_ms = duration_ms
        self.language = language
        self.http_ttfb_ms = http_ttfb_ms
        self.provider = provider


class DeepgramSTTClient:
    """
    Per-session Deepgram client.
    Uses one-shot REST transcription for completed utterances
    (avoids streaming WS complexity while still being fast enough).
    """

    DEEPGRAM_URL = "https://api.deepgram.com/v1/listen"

    def __init__(self, api_key: str, language: str = "en-US", sample_rate: int = 16_000) -> None:
        self.api_key = (api_key or "").strip()
        self.language = language
        self.sample_rate = sample_rate
        self._dg_model = (getattr(voice_settings, "DEEPGRAM_MODEL", None) or "nova-2-general").strip()
        self._session: Optional[Any] = None  # aiohttp.ClientSession
        # After auth failure, skip Deepgram for remaining utterances in this session (Whisper only).
        self._deepgram_disabled: bool = not self.api_key

    async def _get_session(self):
        if self._session is None or self._session.closed:
            import aiohttp

            self._session = aiohttp.ClientSession(
                headers={"Authorization": f"Token {self.api_key}"}
            )
        return self._session

    async def transcribe(self, audio_np: np.ndarray, *, session_id: Optional[str] = None) -> STTResult:
        """
        Transcribe a completed utterance (int16 numpy array).
        Returns STTResult.  Raises STTException on failure.
        """
        t0 = time.monotonic()
        try:
            if self._deepgram_disabled:
                voice_pipeline(session_id, "stt_route", engine="whisper_only", reason="no_deepgram_key")
                try:
                    r = await self._transcribe_whisper(audio_np)
                    voice_pipeline(
                        session_id,
                        "stt_done",
                        provider=r.provider,
                        ms=int((time.monotonic() - t0) * 1000),
                        transcript_chars=len(r.transcript or ""),
                    )
                    return r
                except Exception as wh_exc:
                    raise STTException(f"STT failed (whisper): {wh_exc}") from wh_exc

            try:
                r = await self._transcribe_deepgram(audio_np, session_id=session_id)
                voice_pipeline(
                    session_id,
                    "stt_done",
                    provider=r.provider,
                    ms=int((time.monotonic() - t0) * 1000),
                    transcript_chars=len(r.transcript or ""),
                    deepgram_ttfb_ms=r.http_ttfb_ms,
                )
                return r
            except Exception as dg_exc:
                err_s = str(dg_exc)
                if "401" in err_s or "INVALID_AUTH" in err_s:
                    self._deepgram_disabled = True
                    log.warning(
                        "stt.deepgram_auth_failed_using_whisper_only",
                        error=err_s[:300],
                    )
                else:
                    log.warning("stt.deepgram_failed", error=err_s[:400], fallback="whisper")
                voice_pipeline(session_id, "stt_deepgram_error", error=err_s[:200])
                try:
                    r = await self._transcribe_whisper(audio_np)
                    voice_pipeline(
                        session_id,
                        "stt_done",
                        provider=r.provider,
                        ms=int((time.monotonic() - t0) * 1000),
                        transcript_chars=len(r.transcript or ""),
                        note="after_deepgram_fail",
                    )
                    return r
                except Exception as wh_exc:
                    raise STTException(f"STT failed: deepgram={dg_exc}; whisper={wh_exc}") from wh_exc
        finally:
            log.info("stt.latency_total_ms", latency_ms=int((time.monotonic() - t0) * 1000))

    async def _transcribe_deepgram(
        self, audio_np: np.ndarray, *, session_id: Optional[str] = None
    ) -> STTResult:
        import aiohttp

        pcm_bytes = audio_np.astype(np.int16).tobytes()
        duration_ms = int(len(audio_np) / self.sample_rate * 1000)
        dur_sec = max(0.01, len(audio_np) / float(self.sample_rate))
        # Longer audio needs a longer HTTP window (nova processes whole buffer).
        timeout_total = float(min(45.0, max(12.0, 4.0 + dur_sec * 1.2)))

        params = {
            "model": self._dg_model,
            "language": self.language.split("-")[0],
            "smart_format": "true",
            "punctuate": "true",
            "encoding": "linear16",
            "sample_rate": str(self.sample_rate),
            "channels": "1",
        }

        voice_pipeline(
            session_id,
            "stt_deepgram_request",
            model=self._dg_model,
            pcm_bytes=len(pcm_bytes),
            audio_ms=duration_ms,
            timeout_sec=round(timeout_total, 2),
        )

        session = await self._get_session()
        t_req = time.monotonic()
        http_ttfb_ms: Optional[int] = None
        async with session.post(
            self.DEEPGRAM_URL,
            params=params,
            data=pcm_bytes,
            headers={"Content-Type": "audio/raw"},
            timeout=aiohttp.ClientTimeout(total=timeout_total),
        ) as resp:
            if resp.status != 200:
                text = await resp.text()
                log.warning(
                    "stt.deepgram_http_error",
                    status=resp.status,
                    model=self._dg_model,
                    body_preview=text[:400],
                )
                raise STTException(f"Deepgram {resp.status}: {text[:300]}")

            raw_body = bytearray()
            async for chunk in resp.content.iter_chunked(4096):
                if http_ttfb_ms is None:
                    http_ttfb_ms = int((time.monotonic() - t_req) * 1000)
                raw_body.extend(chunk)
            try:
                import json as _json

                data = _json.loads(raw_body.decode())
            except Exception as exc:
                raise STTException(f"Deepgram JSON parse: {exc}") from exc

        chans = data.get("results", {}).get("channels") or []
        if not chans:
            log.warning("stt.deepgram_empty_channels", model=self._dg_model)
            return STTResult(
                "",
                0.0,
                [],
                duration_ms,
                language="en",
                http_ttfb_ms=http_ttfb_ms,
                provider="deepgram",
            )

        alts = chans[0].get("alternatives") or []
        if not alts:
            log.warning(
                "stt.deepgram_no_alternatives",
                model=self._dg_model,
                duration_ms=duration_ms,
            )
            return STTResult(
                "",
                0.0,
                [],
                duration_ms,
                language="en",
                http_ttfb_ms=http_ttfb_ms,
                provider="deepgram",
            )

        alt = alts[0]
        transcript = alt.get("transcript", "").strip()
        confidence = float(alt.get("confidence", 0.0))
        words = alt.get("words", [])
        detected_lang = chans[0].get("detected_language") or "en"

        log.info(
            "turn.stt",
            provider="deepgram",
            transcript=transcript[:80],
            confidence=confidence,
            duration_ms=duration_ms,
            model=self._dg_model,
        )
        return STTResult(
            transcript,
            confidence,
            words,
            duration_ms,
            language=detected_lang,
            http_ttfb_ms=http_ttfb_ms,
            provider="deepgram",
        )

    async def _transcribe_whisper(self, audio_np: np.ndarray) -> STTResult:
        from voice.core.openai_client import get_async_openai_client

        client = get_async_openai_client()
        pcm_bytes = audio_np.astype(np.int16).tobytes()

        # Build a minimal WAV in-memory
        wav_buf = io.BytesIO()
        _write_wav(wav_buf, pcm_bytes, self.sample_rate)
        wav_buf.seek(0)
        wav_buf.name = "audio.wav"

        duration_ms = int(len(audio_np) / self.sample_rate * 1000)
        resp = await client.audio.transcriptions.create(
            model="whisper-1",
            file=wav_buf,
            language=self.language.split("-")[0],
        )
        transcript = (resp.text or "").strip()
        log.info(
            "turn.stt",
            provider="whisper-fallback",
            transcript=transcript[:80],
            confidence=0.9,
            duration_ms=duration_ms,
        )
        return STTResult(
            transcript,
            0.9,
            [],
            duration_ms,
            http_ttfb_ms=None,
            provider="whisper-fallback",
        )

    async def close(self) -> None:
        if self._session and not self._session.closed:
            await self._session.close()


def _write_wav(buf: io.BytesIO, pcm: bytes, sample_rate: int) -> None:
    """Write a minimal 16-bit mono WAV file into buf."""
    n_channels = 1
    sampwidth = 2
    n_frames = len(pcm) // sampwidth
    data_len = len(pcm)
    buf.write(b"RIFF")
    buf.write(struct.pack("<I", 36 + data_len))
    buf.write(b"WAVE")
    buf.write(b"fmt ")
    buf.write(
        struct.pack(
            "<IHHIIHH",
            16,
            1,
            n_channels,
            sample_rate,
            sample_rate * n_channels * sampwidth,
            n_channels * sampwidth,
            sampwidth * 8,
        )
    )
    buf.write(b"data")
    buf.write(struct.pack("<I", data_len))
    buf.write(pcm)
