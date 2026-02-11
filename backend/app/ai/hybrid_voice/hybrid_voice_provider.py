"""
PersonaPlex-only voice provider (replaces OpenAI TTS when HYBRID_VOICE_ENABLED).

Uses NVIDIA PersonaPlex (moshi.server): PCM16 → Opus → PersonaPlex WebSocket → Opus → PCM16.
Hybrid prompting: text persona (DISC + 16-type + emotion) + optional voice_prompt (.pt).
"""

import asyncio
import logging
from typing import Any, AsyncIterator, Dict, Optional

from app.config import settings

from .personaplex_connector import PersonaPlexConnector

logger = logging.getLogger(__name__)


class HybridVoiceProvider:
    """
    PersonaPlex-only AI voice provider. Implements AIProvider for drop-in use
    in SessionOrchestrator. No Deepgram or sentiment; single S2S path.
    """

    def __init__(
        self,
        openai_api_key: str = "",
        personaplex_url: str = "",
        voice_prompt: Optional[str] = None,
        connector: Optional[PersonaPlexConnector] = None,
    ):
        self.api_key = openai_api_key or getattr(settings, "OPENAI_API_KEY", "")
        self._conn = connector or PersonaPlexConnector(
            url=personaplex_url or settings.PERSONAPLEX_URL,
            voice_prompt=voice_prompt or "NATF2.pt",
        )
        self.is_connected = False
        self._output_queue: asyncio.Queue[Dict[str, Any]] = asyncio.Queue()
        self._consumer_task: Optional[asyncio.Task] = None

    @property
    def latency_ms(self) -> Optional[int]:
        return None

    # Valid PersonaPlex voice files (from NVIDIA personaplex voices dir). OpenAI names map to these.
    PERSONAPLEX_VOICES = frozenset({
        "NATF0.pt", "NATF1.pt", "NATF2.pt", "NATF3.pt",
        "NATM0.pt", "NATM1.pt", "NATM2.pt", "NATM3.pt",
        "VARF0.pt", "VARF1.pt", "VARF2.pt", "VARF3.pt", "VARF4.pt",
        "VARM0.pt", "VARM1.pt", "VARM2.pt", "VARM3.pt", "VARM4.pt",
    })
    DEFAULT_PERSONAPLEX_VOICE = "NATF2.pt"
    # OpenAI Realtime voice names → PersonaPlex .pt (never send alloy.pt etc. to server)
    OPENAI_TO_PERSONAPLEX_VOICE = {
        "alloy": "NATF2.pt", "echo": "NATM2.pt", "fable": "NATF1.pt",
        "onyx": "NATM1.pt", "nova": "NATF3.pt", "shimmer": "VARF2.pt",
    }

    async def connect(
        self,
        system_prompt: str,
        voice: Optional[str] = None,
        model: Optional[str] = None,
        **kwargs,
    ) -> None:
        """Connect to PersonaPlex with text persona (DISC + 16-type + emotion)."""
        if self.is_connected:
            await self.disconnect()

        # Reuse pre-warmed connector if already connected (no delay)
        if self._conn.is_connected:
            self.is_connected = True
            self._consumer_task = asyncio.create_task(self._consume_connector())
            logger.info("HybridVoiceProvider (PersonaPlex) using pre-warmed connection")
            return

        raw = (voice or kwargs.get("voice_prompt") or self.DEFAULT_PERSONAPLEX_VOICE).strip()
        if not raw.endswith(".pt"):
            raw = f"{raw}.pt"
        # Resolve OpenAI names (e.g. alloy.pt) to a valid PersonaPlex voice so server never gets alloy.pt
        voice_prompt = self.OPENAI_TO_PERSONAPLEX_VOICE.get(raw.removesuffix(".pt"), raw)
        if not voice_prompt.endswith(".pt"):
            voice_prompt = f"{voice_prompt}.pt"
        if voice_prompt not in self.PERSONAPLEX_VOICES:
            voice_prompt = self.DEFAULT_PERSONAPLEX_VOICE

        await self._conn.connect(
            text_prompt=system_prompt,
            voice_prompt=voice_prompt,
            seed=42424242,
            fast_start=True,
        )
        self.is_connected = True
        self._consumer_task = asyncio.create_task(self._consume_connector())
        logger.info("HybridVoiceProvider (PersonaPlex) connected, voice_prompt=%s", voice_prompt)

    async def _consume_connector(self) -> None:
        """Forward PersonaPlex audio and transcript to output queue."""
        try:
            async for event in self._conn.receive_events():
                await self._output_queue.put(event)
            await self._output_queue.put({"type": "stream_end", "data": None, "metadata": {}})
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.exception("PersonaPlex consumer error: %s", e)
            await self._output_queue.put({
                "type": "error",
                "data": str(e),
                "metadata": {},
            })

    async def send_audio(self, audio_chunk: bytes) -> None:
        """Send PCM16 to PersonaPlex (encoded to Opus inside connector)."""
        if not self.is_connected:
            return
        await self._conn.send_audio(audio_chunk)

    async def receive_audio(self) -> AsyncIterator[Dict[str, Any]]:
        """Yield audio and transcript from PersonaPlex (PCM16 for frontend)."""
        while self.is_connected:
            try:
                event = await asyncio.wait_for(self._output_queue.get(), timeout=1.0)
            except asyncio.TimeoutError:
                continue
            if event.get("type") == "stream_end":
                break
            if event.get("type") == "transcript":
                yield {
                    "type": "transcript",
                    "data": event.get("data", ""),
                    "metadata": event.get("metadata", {}),
                }
            elif event.get("type") == "audio":
                yield {
                    "type": "audio",
                    "data": event.get("data", b""),
                    "metadata": event.get("metadata", {}),
                }
            elif event.get("type") == "error":
                yield {
                    "type": "error",
                    "data": event.get("data", ""),
                    "metadata": event.get("metadata", {}),
                }

    async def send_text(self, text: str) -> None:
        """PersonaPlex is audio-in/audio-out; text not used for this path."""
        pass

    async def disconnect(self) -> None:
        """Close PersonaPlex connection."""
        self.is_connected = False
        if self._consumer_task and not self._consumer_task.done():
            self._consumer_task.cancel()
            try:
                await self._consumer_task
            except asyncio.CancelledError:
                pass
        await self._conn.disconnect()
        logger.info("HybridVoiceProvider disconnected")

    async def interrupt(self) -> None:
        """PersonaPlex is full-duplex; no explicit interrupt in protocol."""
        pass
