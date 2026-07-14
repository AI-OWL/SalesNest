"""Resolve worker registration name (must match API room dispatch)."""

from __future__ import annotations

import os

_PRODUCTION_AGENT_NAME = "salesnest-voice"
_LOCAL_AGENT_NAME = "salesnest-voice-local"


def resolved_agent_name() -> str:
    configured = (os.getenv("LIVEKIT_AGENT_NAME") or _PRODUCTION_AGENT_NAME).strip()
    api_url = (os.getenv("SALESNEST_API_URL") or "http://localhost:8000").strip().lower()
    is_local_api = "localhost" in api_url or "127.0.0.1" in api_url
    if is_local_api and configured == _PRODUCTION_AGENT_NAME:
        return _LOCAL_AGENT_NAME
    return configured
