"""
STT Client — Deepgram streaming with OpenAI Whisper fallback.

Deepgram prerecorded /listen (raw PCM16 mono, 16 kHz):
  Query: encoding=linear16, sample_rate=16000, channels=1, model (default nova-2-general),
  language=en-US (training passes \"en\" — normalized to en-US). Content-Type: audio/raw.

Fallback: openai.audio.transcriptions (whisper-1) when Deepgram fails.
"""

import asyncio
import io
import struct
import time
from typing import Any, List, Optional, Tuple
from urllib.parse import urlencode

import numpy as np
import structlog

from app.voice.config import voice_settings
from app.voice.pipeline_log import voice_pipeline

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
        self._dg_model = (
            getattr(voice_settings, "DEEPGRAM_MODEL", None) or "nova-2-general"
        ).strip()
        self._session: Optional[Any] = None  # aiohttp.ClientSession
        # After auth failure, skip Deepgram for remaining utterances in this session (Whisper only).
        self._deepgram_disabled: bool = not self.api_key

    async def _get_session(self):
        if self._session is None or self._session.closed:
            import aiohttp

            # Reuse TLS + DNS to Deepgram across utterances (avoids cold-handshake ms each turn).
            connector = aiohttp.TCPConnector(
                limit=32, ttl_dns_cache=300, enable_cleanup_closed=True
            )
            self._session = aiohttp.ClientSession(
                headers={"Authorization": f"Token {self.api_key}"},
                connector=connector,
            )
        return self._session

    def _audio_duration_sec(self, audio_np: np.ndarray) -> float:
        return float(len(audio_np)) / float(self.sample_rate) if len(audio_np) else 0.0

    def _allow_whisper_fallback(self, audio_np: np.ndarray, realtime_mode: bool) -> bool:
        """
        Realtime training calls should fail fast instead of hanging on long Whisper jobs.
        """
        if not realtime_mode:
            return True
        max_sec = float(getattr(voice_settings, "STT_WHISPER_FALLBACK_MAX_AUDIO_SEC", 4.0) or 4.0)
        return self._audio_duration_sec(audio_np) <= max_sec

    async def transcribe(
        self,
        audio_np: np.ndarray,
        *,
        session_id: Optional[str] = None,
        realtime_mode: bool = False,
    ) -> STTResult:
        """
        Transcribe a completed utterance (int16 numpy array).
        Returns STTResult.  Raises STTException on failure.
        """
        t0 = time.monotonic()
        try:
            if self._deepgram_disabled:
                voice_pipeline(
                    session_id, "stt_route", engine="whisper_only", reason="no_deepgram_key"
                )
                try:
                    if not self._allow_whisper_fallback(audio_np, realtime_mode):
                        raise STTException(
                            "Deepgram unavailable; realtime fallback skipped to keep turn latency low."
                        )
                    whisper_timeout = max(
                        1.0,
                        float(
                            getattr(voice_settings, "STT_WHISPER_FALLBACK_TIMEOUT_SEC", 7.0) or 7.0
                        ),
                    )
                    r = await asyncio.wait_for(
                        self._transcribe_whisper(audio_np), timeout=whisper_timeout
                    )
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
                    if not self._allow_whisper_fallback(audio_np, realtime_mode):
                        raise STTException(
                            "Deepgram failed; realtime Whisper fallback skipped for latency."
                        )
                    whisper_timeout = max(
                        1.0,
                        float(
                            getattr(voice_settings, "STT_WHISPER_FALLBACK_TIMEOUT_SEC", 7.0) or 7.0
                        ),
                    )
                    r = await asyncio.wait_for(
                        self._transcribe_whisper(audio_np), timeout=whisper_timeout
                    )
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
                    raise STTException(
                        f"STT failed: deepgram={dg_exc}; whisper={wh_exc}"
                    ) from wh_exc
        finally:
            log.info("stt.latency_total_ms", latency_ms=int((time.monotonic() - t0) * 1000))

    def _deepgram_language_query(self) -> str:
        """
        Deepgram prerecorded /listen expects a BCP-47 tag for many English models.
        Training passes language=\"en\" only — that can yield empty channels; use en-US.
        """
        raw = (self.language or "en-US").strip()
        low = raw.lower()
        if low == "en" or low == "english":
            return "en-US"
        return raw

    async def _transcribe_deepgram(
        self, audio_np: np.ndarray, *, session_id: Optional[str] = None
    ) -> STTResult:
        import aiohttp

        # Raw little-endian PCM16 mono — no WAV header (Deepgram encoding=linear16 expects raw body).
        pcm_i16 = np.ascontiguousarray(audio_np).astype(np.int16, copy=False)
        pcm_bytes = pcm_i16.tobytes()
        duration_ms = int(len(audio_np) / self.sample_rate * 1000)
        dur_sec = max(0.01, len(audio_np) / float(self.sample_rate))
        timeout_min = max(
            1.0,
            float(getattr(voice_settings, "STT_DEEPGRAM_TIMEOUT_MIN_SEC", 4.0) or 4.0),
        )
        timeout_max = max(
            timeout_min,
            float(getattr(voice_settings, "STT_DEEPGRAM_TIMEOUT_MAX_SEC", 9.0) or 9.0),
        )
        # Realtime voice turns should never block for tens of seconds on STT.
        timeout_total = float(min(timeout_max, max(timeout_min, 2.5 + dur_sec * 0.85)))

        # Model from env (voice_settings.DEEPGRAM_MODEL); default nova-2-general per Deepgram docs.
        dg_model = (self._dg_model or "nova-2-general").strip()
        dg_lang = self._deepgram_language_query()
        # Stable query string order for logs and parity with Deepgram examples.
        smart_fmt = (
            "true" if getattr(voice_settings, "DEEPGRAM_BATCH_SMART_FORMAT", False) else "false"
        )
        params: List[Tuple[str, str]] = [
            ("encoding", "linear16"),
            ("sample_rate", "16000"),
            ("channels", "1"),
            ("model", dg_model),
            ("language", dg_lang),
            ("smart_format", smart_fmt),
            ("punctuate", "true"),
        ]

        voice_pipeline(
            session_id,
            "stt_deepgram_request",
            model=dg_model,
            language=dg_lang,
            pcm_bytes=len(pcm_bytes),
            audio_ms=duration_ms,
            timeout_sec=round(timeout_total, 2),
        )

        query = urlencode(params)
        request_url = f"{self.DEEPGRAM_URL}?{query}"
        # Raw PCM — not WAV/WebM (would misalign bytes vs encoding=linear16).
        content_type = "audio/raw"
        post_headers = {"Content-Type": content_type}

        http_session = await self._get_session()
        # aiohttp merges ClientSession default headers with per-request headers.
        effective_headers: dict[str, str] = {}
        for k, v in http_session.headers.items():
            lk = k.lower()
            effective_headers[k] = "Token ****" if lk == "authorization" else str(v)
        for k, v in post_headers.items():
            effective_headers[k] = v
        log.info(
            "stt.deepgram.request_debug",
            url=request_url,
            headers=effective_headers,
            pcm_bytes=len(pcm_bytes),
            session_id=session_id,
        )

        t_req = time.monotonic()
        http_ttfb_ms: Optional[int] = None
        async with http_session.post(
            self.DEEPGRAM_URL,
            params=params,
            data=pcm_bytes,
            headers=post_headers,
            timeout=aiohttp.ClientTimeout(total=timeout_total),
        ) as resp:
            if resp.status != 200:
                text = await resp.text()
                log.warning(
                    "stt.deepgram_http_error",
                    status=resp.status,
                    model=dg_model,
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
            log.warning("stt.deepgram_empty_channels", model=dg_model)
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
                model=dg_model,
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
            model=dg_model,
        )
        if http_ttfb_ms is not None and int(http_ttfb_ms) > 2000:
            log.warning(
                "stt.deepgram_slow_response",
                http_ttfb_ms=int(http_ttfb_ms),
                pcm_bytes=len(pcm_bytes),
                audio_ms=duration_ms,
                model=dg_model,
                hint="Often upload+API queue or network; reuse HTTP session per voice session helps.",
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
        from app.voice.core.openai_client import get_async_openai_client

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


async def close_deepgram_client_for_session(session: Any) -> None:
    """Close STT HTTP client stored on the voice session (call from WS finally)."""
    cli: Optional[DeepgramSTTClient] = getattr(session, "_deepgram_stt_reuse", None)
    if cli is None:
        return
    try:
        await cli.close()
    except Exception:
        pass
    try:
        delattr(session, "_deepgram_stt_reuse")
    except Exception:
        setattr(session, "_deepgram_stt_reuse", None)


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
