"""
PersonaPlex Connector — real moshi.server protocol (NVIDIA/personaplex).

- Connects via GET /api/chat?voice_prompt=...&text_prompt=...&seed=...
- Sends: binary 0x01 + Opus bytes (PCM16 from frontend is encoded to Opus via sphn).
- Receives: 0x00 handshake, 0x01 + Opus (decoded to PCM16 for frontend), 0x02 + UTF-8 text.
"""

import asyncio
import logging
from typing import Any, AsyncIterator, Dict, Optional
from urllib.parse import urlencode, urlparse

import numpy as np
import websockets

from app.config import settings

logger = logging.getLogger(__name__)

PERSONAPLEX_SAMPLE_RATE = 24000
# Opus frame ~20 ms at 24 kHz = 480 samples = 960 bytes PCM16
OPUS_FRAME_SAMPLES = 480
OPUS_FRAME_BYTES = OPUS_FRAME_SAMPLES * 2

# Message kind bytes (matches moshi.server and client protocol)
KIND_HANDSHAKE = 0x00
KIND_AUDIO = 0x01
KIND_TEXT = 0x02


def _pcm16_to_float(pcm16_bytes: bytes) -> np.ndarray:
    """Convert PCM16 bytes to float32 mono [-1, 1]."""
    n = len(pcm16_bytes) // 2
    samples = np.frombuffer(pcm16_bytes, dtype=np.int16)
    return samples.astype(np.float32) / 32768.0


def _float_to_pcm16(arr: np.ndarray) -> bytes:
    """Convert float32 mono to PCM16 bytes."""
    clipped = np.clip(arr * 32767.0, -32768, 32767)
    return clipped.astype(np.int16).tobytes()


def _ensure_sphn():
    """Import sphn for Opus encode/decode; raise if missing."""
    try:
        import sphn  # noqa: F401
        return True
    except ImportError:
        raise ImportError(
            "PersonaPlex connector requires 'sphn' for Opus. Install with: pip install sphn>=0.1.4,<0.2"
        )


class PersonaPlexConnector:
    """
    Connects to PersonaPlex (moshi.server) for real-time speech-to-speech.
    Protocol: WebSocket GET /api/chat with query params; binary frames 0x01=audio (Opus), 0x02=text.
    """

    def __init__(
        self,
        url: Optional[str] = None,
        voice_prompt: Optional[str] = None,
    ):
        self.base_url = (url or settings.PERSONAPLEX_URL).rstrip("/")
        self.voice_prompt = voice_prompt or "NATF2.pt"
        self._ws: Optional[websockets.WebSocketClientProtocol] = None
        self._audio_queue: asyncio.Queue[Dict[str, Any]] = asyncio.Queue()
        self._receive_task: Optional[asyncio.Task] = None
        self._closed = False
        self._opus_writer = None
        self._opus_reader = None
        self._pcm_buffer = bytearray()

    @property
    def is_connected(self) -> bool:
        """True if WebSocket is open and handshake was received (receive loop may be running)."""
        return bool(self._ws and not self._ws.closed)

    # Max length for text_prompt in URL to avoid server/reverse-proxy limits (often 8K total URL)
    MAX_TEXT_PROMPT_LEN = 6000
    # Short prompt for fast_start: server pre-warms this so handshake returns in ~5s (full persona not used)
    FAST_START_PROMPT = "You are a buyer in a sales training call. Stay in character. Be concise and natural."

    def _chat_url(self, text_prompt: str, seed: int = 42424242, fast_start: bool = False) -> str:
        """Build WebSocket URL for /api/chat with query params."""
        if fast_start:
            text_prompt = self.FAST_START_PROMPT
        elif len(text_prompt) > self.MAX_TEXT_PROMPT_LEN:
            text_prompt = text_prompt[: self.MAX_TEXT_PROMPT_LEN] + " [truncated]"
            logger.warning(
                "PersonaPlex text_prompt truncated to %s chars to fit URL limit",
                self.MAX_TEXT_PROMPT_LEN,
            )
        path = "/api/chat"
        parsed = urlparse(self.base_url)
        scheme = "wss" if parsed.scheme == "https" else "ws"
        netloc = parsed.netloc or parsed.path
        if not netloc:
            netloc = "localhost:8998"
        base = f"{scheme}://{netloc}"
        params = {
            "voice_prompt": self.voice_prompt,
            "text_prompt": text_prompt,
            "seed": seed,
        }
        if fast_start:
            params["fast_start"] = "1"
        query = urlencode(params)
        return f"{base}{path}?{query}"

    async def connect(
        self,
        text_prompt: str,
        voice_prompt: Optional[str] = None,
        seed: int = 42424242,
        **kwargs,
    ) -> None:
        """
        Establish WebSocket to PersonaPlex (moshi.server).
        text_prompt is the persona (DISC + 16-type + emotion); server wraps with <system>...</system>.
        """
        _ensure_sphn()
        import sphn

        if self._ws and not self._ws.closed:
            await self.disconnect()

        if voice_prompt is not None:
            self.voice_prompt = voice_prompt

        fast_start = kwargs.get("fast_start", True)
        ws_url = self._chat_url(text_prompt=text_prompt, seed=seed, fast_start=fast_start)
        self._closed = False
        self._pcm_buffer = bytearray()
        self._opus_writer = sphn.OpusStreamWriter(PERSONAPLEX_SAMPLE_RATE)
        self._opus_reader = sphn.OpusStreamReader(PERSONAPLEX_SAMPLE_RATE)

        self._ws = await websockets.connect(
            ws_url,
            ping_interval=30,
            ping_timeout=300 if not fast_start else 20,
            close_timeout=10,
        )
        logger.info(
            "PersonaPlex WebSocket connected%s",
            ", waiting for handshake (fast_start)..." if fast_start else " (server may take 1–2 min on CPU)...",
        )

        # Wait for handshake (0x00). Server may close if e.g. voice_prompt file not found.
        try:
            raw = await self._ws.recv()
        except Exception as e:
            await self._ws.close()
            self._ws = None
            raise RuntimeError(
                f"PersonaPlex server closed the connection before handshake. "
                f"Ensure the server is running at {self.base_url} and voice_prompt is valid (e.g. NATF2.pt). Original: {e!s}"
            ) from e
        if isinstance(raw, bytes) and len(raw) >= 1 and raw[0] == KIND_HANDSHAKE:
            logger.info("PersonaPlex handshake received")
        else:
            logger.warning("PersonaPlex unexpected first message: %s", type(raw))

        self._receive_task = asyncio.create_task(self._receive_loop())

    async def _receive_loop(self) -> None:
        """Consume binary messages from PersonaPlex; decode Opus to PCM16 and queue."""
        import sphn

        try:
            while self._ws and not self._ws.closed and not self._closed:
                try:
                    raw = await asyncio.wait_for(self._ws.recv(), timeout=30.0)
                except asyncio.TimeoutError:
                    continue
                except Exception:
                    break

                if not isinstance(raw, bytes) or len(raw) == 0:
                    continue

                kind = raw[0]
                payload = raw[1:]

                if kind == KIND_AUDIO:
                    self._opus_reader.append_bytes(payload)
                    while True:
                        pcm = self._opus_reader.read_pcm()
                        if pcm is None:
                            break
                        arr = np.asarray(pcm, dtype=np.float32)
                        if arr.size == 0:
                            break
                        arr = arr.flatten()
                        pcm16 = _float_to_pcm16(arr)
                        await self._audio_queue.put({
                            "type": "audio",
                            "data": pcm16,
                            "metadata": {},
                        })
                elif kind == KIND_TEXT:
                    try:
                        text = payload.decode("utf-8")
                        await self._audio_queue.put({
                            "type": "transcript",
                            "data": text,
                            "metadata": {},
                        })
                    except Exception:
                        pass
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.exception("PersonaPlex receive loop error: %s", e)
        finally:
            await self._audio_queue.put({
                "type": "stream_end",
                "data": None,
                "metadata": {},
            })

    async def send_audio(self, pcm16_chunk: bytes) -> None:
        """Encode PCM16 to Opus and send 0x01 + Opus to PersonaPlex."""
        if not self._ws or self._ws.closed or not self._opus_writer:
            return

        self._pcm_buffer.extend(pcm16_chunk)
        while len(self._pcm_buffer) >= OPUS_FRAME_BYTES:
            frame = bytes(self._pcm_buffer[:OPUS_FRAME_BYTES])
            self._pcm_buffer = self._pcm_buffer[OPUS_FRAME_BYTES:]
            float_mono = _pcm16_to_float(frame)
            self._opus_writer.append_pcm(float_mono)
            opus_bytes = self._opus_writer.read_bytes()
            if opus_bytes:
                if hasattr(opus_bytes, "tobytes"):
                    opus_bytes = opus_bytes.tobytes()
                elif not isinstance(opus_bytes, bytes):
                    opus_bytes = bytes(opus_bytes)
                await self._ws.send(bytes([KIND_AUDIO]) + opus_bytes)

    async def receive_events(self) -> AsyncIterator[Dict[str, Any]]:
        """Yield audio and transcript events (zero-buffer)."""
        while not self._closed:
            try:
                event = await asyncio.wait_for(self._audio_queue.get(), timeout=1.0)
            except asyncio.TimeoutError:
                continue
            if event.get("type") == "stream_end":
                break
            yield event

    async def disconnect(self) -> None:
        """Close WebSocket and cancel receive task."""
        self._closed = True
        if self._receive_task and not self._receive_task.done():
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass
        if self._ws and not self._ws.closed:
            await self._ws.close()
            self._ws = None
        self._opus_writer = None
        self._opus_reader = None
        logger.info("PersonaPlex disconnected")