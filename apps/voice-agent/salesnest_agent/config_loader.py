"""Load per-session agent config from the SalesNest API (or local fallback for console)."""

from __future__ import annotations

import json
import logging
import os
from typing import Any

from livekit.agents import JobContext

from salesnest_agent.api_client import fetch_agent_config
from salesnest_agent.local_config import console_agent_config
from salesnest_agent.room_utils import is_console_room

logger = logging.getLogger("salesnest-voice")


def defer_greeting_from_job(ctx: JobContext) -> bool:
    for raw in (
        getattr(ctx.job, "metadata", None),
        getattr(getattr(ctx.job, "agent_dispatch", None), "metadata", None),
    ):
        text = (raw or "").strip()
        if not text:
            continue
        try:
            meta = json.loads(text)
        except json.JSONDecodeError:
            continue
        if meta.get("defer_greeting"):
            return True
    return False


async def load_agent_config(ctx: JobContext, session_id: str | None) -> dict[str, Any]:
    """
    Production rooms: GET /api/voice/livekit/internal/sessions/{id}/agent-config
    Console room: built-in sample prospect, or SALESNEST_CONSOLE_SESSION_ID override.
    """
    if is_console_room(ctx.room.name):
        override = (os.getenv("SALESNEST_CONSOLE_SESSION_ID") or "").strip()
        if override:
            try:
                return await fetch_agent_config(
                    override,
                    defer_greeting=defer_greeting_from_job(ctx),
                )
            except Exception:
                logger.warning(
                    "console_api_config_failed session_id=%s — using local fallback",
                    override,
                    exc_info=True,
                )
        return console_agent_config()

    if not session_id:
        raise ValueError(f"room_missing_session_id room={ctx.room.name}")

    return await fetch_agent_config(
        session_id,
        defer_greeting=defer_greeting_from_job(ctx),
    )
