"""Resolve LiveKit agent dispatch name (isolates local dev from production workers)."""

from __future__ import annotations

from app.config import settings
from app.voice.livekit.config import livekit_settings

_PRODUCTION_AGENT_NAME = "salesnest-voice"
_LOCAL_AGENT_NAME = "salesnest-voice-local"


def resolved_livekit_agent_name() -> str:
    """
    Agent name embedded in room tokens for explicit dispatch.

    When DEBUG is on and the env still uses the production name, switch to a
    local-only name so LiveKit does not route localhost sessions to EC2 workers.
    """
    configured = (livekit_settings.LIVEKIT_AGENT_NAME or _PRODUCTION_AGENT_NAME).strip()
    if settings.DEBUG and configured == _PRODUCTION_AGENT_NAME:
        return _LOCAL_AGENT_NAME
    return configured
