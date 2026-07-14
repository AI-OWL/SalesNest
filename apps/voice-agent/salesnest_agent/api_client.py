"""HTTP client for SalesNest API — session config + completion hooks."""

from __future__ import annotations

import logging
import os
from typing import Any

import httpx

logger = logging.getLogger("salesnest-voice")

API_URL = (os.getenv("SALESNEST_API_URL") or "http://localhost:8000").rstrip("/")
AGENT_SECRET = (os.getenv("VOICE_AGENT_INTERNAL_SECRET") or "").strip()


def _headers() -> dict[str, str]:
    h: dict[str, str] = {"Accept": "application/json"}
    if AGENT_SECRET:
        h["X-Voice-Agent-Secret"] = AGENT_SECRET
    return h


async def fetch_agent_config(session_id: str, *, defer_greeting: bool = False) -> dict[str, Any]:
    query = "?defer_greeting=true" if defer_greeting else ""
    async with httpx.AsyncClient(timeout=30.0) as client:
        r = await client.get(
            f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/agent-config{query}",
            headers=_headers(),
        )
        if r.is_error:
            logger.error(
                "agent_config_http_error status=%s body=%s session_id=%s",
                r.status_code,
                r.text[:500],
                session_id,
            )
        r.raise_for_status()
        return r.json()


async def complete_session(
    session_id: str,
    *,
    transcript: list[dict[str, str]] | None = None,
    duration_sec: float | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {}
    if transcript:
        payload["transcript"] = transcript
    if duration_sec is not None:
        payload["duration_sec"] = duration_sec
    async with httpx.AsyncClient(timeout=60.0) as client:
        r = await client.post(
            f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/complete",
            headers={**_headers(), "Content-Type": "application/json"},
            json=payload,
        )
        r.raise_for_status()
        return r.json()
