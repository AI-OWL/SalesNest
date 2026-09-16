"""HTTP client for SalesNest API — session config + completion hooks."""

from __future__ import annotations

import asyncio
import logging
import os
from typing import Any

import httpx

logger = logging.getLogger("salesnest-voice")

API_URL = (os.getenv("SALESNEST_API_URL") or "http://localhost:8000").rstrip("/")
AGENT_SECRET = (os.getenv("VOICE_AGENT_INTERNAL_SECRET") or "").strip()

# Keep well under the frontend agent-join wait (45s) so a slow API can still recover.
_CONFIG_ATTEMPTS = 3
_CONFIG_TIMEOUT_SEC = 12.0
_CONFIG_RETRY_BACKOFF_SEC = (0.4, 1.0)


def _headers() -> dict[str, str]:
    h: dict[str, str] = {"Accept": "application/json"}
    if AGENT_SECRET:
        h["X-Voice-Agent-Secret"] = AGENT_SECRET
    return h


async def fetch_agent_config(
    session_id: str, *, defer_greeting: bool = False
) -> dict[str, Any]:
    query = "?defer_greeting=true" if defer_greeting else ""
    url = f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/agent-config{query}"
    last_exc: Exception | None = None

    for attempt in range(1, _CONFIG_ATTEMPTS + 1):
        try:
            async with httpx.AsyncClient(
                timeout=_CONFIG_TIMEOUT_SEC, follow_redirects=True
            ) as client:
                r = await client.get(url, headers=_headers())
                if r.is_error:
                    logger.error(
                        "agent_config_http_error status=%s body=%s session_id=%s attempt=%s",
                        r.status_code,
                        r.text[:500],
                        session_id,
                        attempt,
                    )
                # Auth / not-found will not recover on retry
                if r.status_code in (401, 403, 404):
                    r.raise_for_status()
                r.raise_for_status()
                return r.json()
        except Exception as exc:
            last_exc = exc
            if attempt >= _CONFIG_ATTEMPTS:
                break
            delay = _CONFIG_RETRY_BACKOFF_SEC[
                min(attempt - 1, len(_CONFIG_RETRY_BACKOFF_SEC) - 1)
            ]
            logger.warning(
                "agent_config_retry session_id=%s attempt=%s delay=%.1f err=%s",
                session_id,
                attempt,
                delay,
                exc,
            )
            await asyncio.sleep(delay)

    assert last_exc is not None
    raise last_exc


async def complete_session(
    session_id: str,
    *,
    transcript: list[dict[str, str]] | None = None,
    duration_sec: float | None = None,
    emotion_summary: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {}
    if transcript:
        payload["transcript"] = transcript
    if duration_sec is not None:
        payload["duration_sec"] = duration_sec
    if emotion_summary:
        payload["emotion_summary"] = emotion_summary
    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
        r = await client.post(
            f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/complete",
            headers={**_headers(), "Content-Type": "application/json"},
            json=payload,
        )
        r.raise_for_status()
        return r.json()


async def assess_emotion_turn(
    session_id: str,
    *,
    user_text: str,
    recent_history: list[dict[str, str]] | None = None,
    buyer_text: str | None = None,
) -> dict[str, Any]:
    """Classify rep utterance → update buyer emotional state (API-side)."""
    payload: dict[str, Any] = {"user_text": user_text}
    if recent_history:
        payload["recent_history"] = recent_history
    if buyer_text:
        payload["buyer_text"] = buyer_text
    async with httpx.AsyncClient(timeout=2.0, follow_redirects=True) as client:
        r = await client.post(
            f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/emotion-turn",
            headers={**_headers(), "Content-Type": "application/json"},
            json=payload,
        )
        r.raise_for_status()
        return r.json()
