"""
WebSocket JSON Adapter

Wraps a FastAPI WebSocket so that `send_bytes(pcm)` is transparently
converted to the existing frontend JSON protocol:
    {type: "audio", data: "<base64>"}

This allows the entire voice engine (TTS, audio_output) to keep using
`ws.send_bytes()` internally while the frontend receives JSON messages
that the existing voiceSessionStore can consume without any protocol changes.
"""

import base64
import json
from typing import Any


class JsonWebSocketAdapter:
    """
    Drop-in wrapper around a FastAPI WebSocket that speaks the existing
    SalesNest frontend WS protocol (JSON + base64 audio).

    Usage:
        adapted_ws = JsonWebSocketAdapter(real_ws)
        session = ConversationSession(ws=adapted_ws, ...)
    """

    def __init__(self, ws: Any) -> None:
        self._ws = ws

    # ── Audio output ───────────────────────────────────────────────────────────

    async def send_bytes(self, data: bytes) -> None:
        """
        Convert raw PCM bytes → base64 JSON audio message.
        This is called by TTSEngine for every audio chunk.
        The frontend store dispatches `ai-audio` custom events from these.
        """
        audio_b64 = base64.b64encode(data).decode("ascii")
        await self._ws.send_text(json.dumps({"type": "audio", "data": audio_b64}))

    # ── Control messages ───────────────────────────────────────────────────────

    async def send_text(self, text: str) -> None:
        """Pass through control/transcript messages unchanged."""
        await self._ws.send_text(text)

    async def send_json(self, payload: dict) -> None:
        await self._ws.send_text(json.dumps(payload))

    # ── Receive ────────────────────────────────────────────────────────────────

    async def receive(self) -> dict:
        return await self._ws.receive()

    async def accept(self) -> None:
        await self._ws.accept()

    async def close(self, code: int = 1000) -> None:
        try:
            await self._ws.close(code)
        except Exception:
            pass
