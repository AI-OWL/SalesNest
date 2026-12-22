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

# Keep under the frontend agent-join wait (~45s) so a slow API can still recover.
_CONFIG_ATTEMPTS = 4
_CONFIG_TIMEOUT_SEC = 22.0
_CONFIG_RETRY_BACKOFF_SEC = (0.5, 1.2, 2.0)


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


_COACH_HINT_TIMEOUT_SEC = 12.0


async def fetch_practice_coach_hint(
    session_id: str,
    *,
    rep_line: str,
    turn_index: int,
    transcript: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    payload = {
        "rep_line": rep_line,
        "turn_index": turn_index,
        "transcript": transcript or [],
    }
    try:
        async with httpx.AsyncClient(
            timeout=_COACH_HINT_TIMEOUT_SEC, follow_redirects=True
        ) as client:
            r = await client.post(
                f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/practice-coach-hint",
                headers={**_headers(), "Content-Type": "application/json"},
                json=payload,
            )
            if r.is_error:
                logger.warning(
                    "practice_coach_hint_http status=%s session_id=%s",
                    r.status_code,
                    session_id,
                )
                return {}
            return r.json()
    except Exception as exc:
        logger.warning("practice_coach_hint_skip session_id=%s err=%s", session_id, exc)
        return {}


async def report_voice_selection(
    session_id: str,
    *,
    selected_voice_id: str,
    selected_voice_provider: str,
    selected_voice_label: str | None = None,
    voice_seed: str | None = None,
    setup_hash: str | None = None,
) -> None:
    """Persist chosen voice metadata once at call start so replays & audits record who spoke."""
    if not session_id:
        return
    payload: dict[str, Any] = {
        "selected_voice_id": selected_voice_id,
        "selected_voice_provider": selected_voice_provider,
    }
    if selected_voice_label:
        payload["selected_voice_label"] = selected_voice_label
    if voice_seed:
        payload["voice_seed"] = voice_seed
    if setup_hash:
        payload["setup_hash"] = setup_hash
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            r = await client.post(
                f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/voice-selection",
                headers={**_headers(), "Content-Type": "application/json"},
                json=payload,
            )
            if r.is_error:
                logger.warning(
                    "voice_selection_report_http status=%s session_id=%s",
                    r.status_code,
                    session_id,
                )
    except Exception as exc:
        logger.warning(
            "voice_selection_report_skip session_id=%s err=%s", session_id, exc
        )


async def complete_session(
    session_id: str,
    *,
    transcript: list[dict[str, str]] | None = None,
    duration_sec: float | None = None,
    call_end_reason: str | None = None,
    call_end_message: str | None = None,
    selected_voice_id: str | None = None,
    selected_voice_provider: str | None = None,
    voice_seed: str | None = None,
    setup_hash: str | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {}
    if transcript:
        payload["transcript"] = transcript
    if duration_sec is not None:
        payload["duration_sec"] = duration_sec
    if call_end_reason:
        payload["call_end_reason"] = call_end_reason
    if call_end_message:
        payload["call_end_message"] = call_end_message
    if selected_voice_id:
        payload["selected_voice_id"] = selected_voice_id
    if selected_voice_provider:
        payload["selected_voice_provider"] = selected_voice_provider
    if voice_seed:
        payload["voice_seed"] = voice_seed
    if setup_hash:
        payload["setup_hash"] = setup_hash
    async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
        r = await client.post(
            f"{API_URL}/api/voice/livekit/internal/sessions/{session_id}/complete",
            headers={**_headers(), "Content-Type": "application/json"},
            json=payload,
        )
        r.raise_for_status()
        return r.json()
