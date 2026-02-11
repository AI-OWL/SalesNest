"""
Deepgram Nova-2 streaming connector for ultra-fast transcription.

Uses the live WebSocket API (phonecall model) for the Logic stream.
"""

import asyncio
import json
import logging
from typing import Any, AsyncIterator, Dict, Optional

import websockets

from app.config import settings

logger = logging.getLogger(__name__)

DEEPGRAM_WS_URL = "wss://api.deepgram.com/v1/listen"
SAMPLE_RATE = 24000
ENCODING = "linear16"


class DeepgramConnector:
    """
    Streams PCM16 audio to Deepgram and yields transcript events.
    Used for conversion-event detection and sentiment input.
    """

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or settings.DEEPGRAM_API_KEY
        self._ws: Optional[websockets.WebSocketClientProtocol] = None
        self._queue: asyncio.Queue[Dict[str, Any]] = asyncio.Queue()
        self._receive_task: Optional[asyncio.Task] = None
        self._closed = False

    async def connect(
        self,
        model: str = "nova-2-phonecall",
        language: str = "en",
        punctuate: bool = True,
        interim_results: bool = False,
        vad_events: bool = True,
    ) -> None:
        """Open Deepgram live WebSocket with phonecall-optimized options."""
        if not self.api_key:
            raise ValueError("DEEPGRAM_API_KEY is required for HybridVoiceProvider")

        if self._ws and not self._ws.closed:
            await self.disconnect()

        params = [
            f"encoding={ENCODING}",
            f"sample_rate={SAMPLE_RATE}",
            f"model={model}",
            f"language={language}",
            f"punctuate={'true' if punctuate else 'false'}",
            f"interim_results={'true' if interim_results else 'false'}",
            f"vad_events={'true' if vad_events else 'false'}",
        ]
        url = f"{DEEPGRAM_WS_URL}?{'&'.join(params)}"
        headers = {"Authorization": f"Token {self.api_key}"}

        self._closed = False
        self._ws = await websockets.connect(
            url,
            additional_headers=headers,
            ping_interval=20,
            ping_timeout=10,
        )
        logger.info("Deepgram WebSocket connected (model=%s)", model)
        self._receive_task = asyncio.create_task(self._receive_loop())

    async def _receive_loop(self) -> None:
        while self._ws and not self._ws.closed and not self._closed:
            try:
                raw = await asyncio.wait_for(self._ws.recv(), timeout=30.0)
            except asyncio.TimeoutError:
                continue
            except websockets.exceptions.ConnectionClosed:
                break
            if isinstance(raw, bytes):
                continue
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            kind = msg.get("type")
            if kind == "Results":
                channel = msg.get("channel")
                if channel:
                    alts = channel.get("alternatives") or []
                    if alts:
                        transcript = (alts[0].get("transcript") or "").strip()
                        if transcript:
                            is_final = msg.get("speech_final", True)
                            await self._queue.put({
                                "type": "transcript",
                                "transcript": transcript,
                                "is_final": is_final,
                                "metadata": msg.get("metadata", {}),
                            })
            elif kind == "SpeechStarted":
                await self._queue.put({
                    "type": "speech_started",
                    "metadata": msg,
                })
            elif kind == "UtteranceEnd":
                await self._queue.put({
                    "type": "utterance_end",
                    "metadata": msg,
                })
            elif kind == "error":
                logger.warning("Deepgram error: %s", msg)

        await self._queue.put({"type": "stream_end"})

    async def send_audio(self, pcm16_chunk: bytes) -> None:
        """Send raw PCM16 chunk (binary frame)."""
        if not self._ws or self._ws.closed:
            return
        await self._ws.send(pcm16_chunk)

    async def receive_events(self) -> AsyncIterator[Dict[str, Any]]:
        """Yield transcript and VAD events."""
        while not self._closed:
            try:
                ev = await asyncio.wait_for(self._queue.get(), timeout=1.0)
            except asyncio.TimeoutError:
                continue
            if ev.get("type") == "stream_end":
                break
            yield ev

    async def disconnect(self) -> None:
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
        logger.info("Deepgram disconnected")
