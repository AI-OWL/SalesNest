"""
Shared OpenAI async client for chat + TTS.

A single AsyncOpenAI instance reuses HTTP connections and TLS sessions, reducing
first-request latency on every turn compared to constructing a new client per call.
"""

from __future__ import annotations

from typing import Any, Optional

import structlog

from app.voice.config import voice_settings

log = structlog.get_logger(__name__)

_async_client: Optional[Any] = None


def get_async_openai_client() -> Any:
    """Lazy singleton AsyncOpenAI — thread-safe enough for asyncio event loop use."""
    global _async_client
    if _async_client is None:
        import httpx
        import openai

        # Bounded timeouts so a wedged connection fails instead of hanging many minutes.
        _timeout = httpx.Timeout(connect=20.0, read=120.0, write=30.0, pool=10.0)
        _async_client = openai.AsyncOpenAI(
            api_key=voice_settings.OPENAI_API_KEY,
            timeout=_timeout,
        )
        log.info("openai.async_client_ready")
    return _async_client
