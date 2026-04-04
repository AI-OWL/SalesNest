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

log = structlog.get_logger(__name__)


class STTException(Exception):
    pass


class STTResult:
    __slots__ = ("transcript", "confidence", "words", "duration_ms", "language")

    def __init__(
        self,
        transcript: str,
        confidence: float,
        words: list,
        duration_ms: int,
        language: str = "en",
    ) -> None:
        self.transcript = transcript
        self.confidence = confidence
        self.words = words
        self.duration_ms = duration_ms
        self.language = language


class DeepgramSTTClient:
    """
    Per-session Deepgram client.
    Uses one-shot REST transcription for completed utterances
    (avoids streaming WS complexity while still being fast enough).
    """

    DEEPGRAM_URL = "https://api.deepgram.com/v1/listen"

    def __init__(self, api_key: str, language: str = "en-US", sample_rate: int = 16_000) -> None:
        self.api_key = api_key
        self.language = language
        self.sample_rate = sample_rate
        self._session: Optional[Any] = None  # aiohttp.ClientSession

    async def _get_session(self):
        if self._session is None or self._session.closed:
            import aiohttp

            self._session = aiohttp.ClientSession(
                headers={"Authorization": f"Token {self.api_key}"}
            )
        return self._session

    async def transcribe(self, audio_np: np.ndarray) -> STTResult:
        """
        Transcribe a completed utterance (int16 numpy array).
        Returns STTResult.  Raises STTException on failure.
        """
        t0 = time.monotonic()
        try:
            return await self._transcribe_deepgram(audio_np)
        except Exception as dg_exc:
            log.warning("stt.deepgram_failed", error=str(dg_exc), fallback="whisper")
            try:
                return await self._transcribe_whisper(audio_np)
            except Exception as wh_exc:
                raise STTException(f"STT failed: deepgram={dg_exc}; whisper={wh_exc}") from wh_exc
        finally:
            latency_ms = int((time.monotonic() - t0) * 1000)
            log.info("stt.latency", latency_ms=latency_ms)

    async def _transcribe_deepgram(self, audio_np: np.ndarray) -> STTResult:
        import aiohttp

        pcm_bytes = audio_np.astype(np.int16).tobytes()
        duration_ms = int(len(audio_np) / self.sample_rate * 1000)

        # Lock STT to English (SalesNest U.S. practice). Primary code keeps recognition on en, not multilingual auto-detect.
        lang = (self.language or "en-US").strip()
        primary = lang.split("-")[0].lower() or "en"
        params = {
            "model": "nova-2",
            "language": primary,
            "smart_format": "true",
            "punctuate": "true",
            "encoding": "linear16",
            "sample_rate": str(self.sample_rate),
            "channels": "1",
        }

        session = await self._get_session()
        async with session.post(
            self.DEEPGRAM_URL,
            params=params,
            data=pcm_bytes,
            headers={"Content-Type": "audio/raw"},
            timeout=aiohttp.ClientTimeout(total=8),
        ) as resp:
            if resp.status != 200:
                text = await resp.text()
                raise STTException(f"Deepgram {resp.status}: {text[:200]}")

            data = await resp.json()

        try:
            alt = data["results"]["channels"][0]["alternatives"][0]
            transcript = alt.get("transcript", "").strip()
            confidence = float(alt.get("confidence", 0.0))
            words = alt.get("words", [])
            detected_lang = (
                data.get("results", {}).get("channels", [{}])[0].get("detected_language", "en")
            )
        except (KeyError, IndexError) as exc:
            raise STTException(f"Deepgram parse error: {exc}") from exc

        log.info(
            "turn.stt",
            provider="deepgram",
            transcript=transcript[:80],
            confidence=confidence,
            duration_ms=duration_ms,
        )
        return STTResult(transcript, confidence, words, duration_ms, language=detected_lang)

    async def _transcribe_whisper(self, audio_np: np.ndarray) -> STTResult:
        import openai

        from voice.config import voice_settings

        client = openai.AsyncOpenAI(api_key=voice_settings.OPENAI_API_KEY)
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
        return STTResult(transcript, 0.9, [], duration_ms)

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
