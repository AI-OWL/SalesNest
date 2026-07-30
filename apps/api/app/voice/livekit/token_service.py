"""Mint LiveKit room access tokens and explicitly dispatch the voice agent."""

from __future__ import annotations

import json
import logging
from datetime import timedelta

from livekit import api

from app.voice.livekit.agent_name import resolved_livekit_agent_name
from app.voice.livekit.config import livekit_settings

log = logging.getLogger(__name__)


def room_name_for_session(session_id: str) -> str:
    prefix = (livekit_settings.VOICE_ROOM_PREFIX or "salesnest").strip()
    return f"{prefix}-{session_id}"


def _agent_name() -> str:
    return resolved_livekit_agent_name()


def _livekit_http_url() -> str:
    """SDK expects https://… even when clients use wss://…"""
    url = (livekit_settings.LIVEKIT_URL or "").strip().rstrip("/")
    if url.startswith("wss://"):
        return "https://" + url[len("wss://") :]
    if url.startswith("ws://"):
        return "http://" + url[len("ws://") :]
    return url


def _agent_metadata(*, defer_greeting: bool = False) -> str:
    return json.dumps({"defer_greeting": True}) if defer_greeting else ""


def _room_agent_dispatch(*, defer_greeting: bool = False) -> api.RoomAgentDispatch:
    return api.RoomAgentDispatch(
        agent_name=_agent_name(),
        metadata=_agent_metadata(defer_greeting=defer_greeting),
    )


def _lk_api() -> api.LiveKitAPI:
    if not livekit_settings.LIVEKIT_API_KEY or not livekit_settings.LIVEKIT_API_SECRET:
        raise ValueError("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set")
    http_url = _livekit_http_url()
    if not http_url:
        raise ValueError("LIVEKIT_URL must be set")
    return api.LiveKitAPI(
        http_url,
        livekit_settings.LIVEKIT_API_KEY,
        livekit_settings.LIVEKIT_API_SECRET,
    )


async def dispatch_voice_agent(
    session_id: str,
    *,
    defer_greeting: bool = False,
) -> str:
    """
    Explicitly ask LiveKit to assign the voice worker to this room.

    Token RoomAgentDispatch alone can miss when the only worker briefly reports
    unavailable (CPU load). Calling CreateDispatch again on retry recovers most
    intermittent \"agent did not join\" failures.
    """
    room = room_name_for_session(session_id)
    agent = _agent_name()
    lk = _lk_api()
    try:
        dispatch = await lk.agent_dispatch.create_dispatch(
            api.CreateAgentDispatchRequest(
                agent_name=agent,
                room=room,
                metadata=_agent_metadata(defer_greeting=defer_greeting),
            )
        )
        dispatch_id = getattr(dispatch, "id", None) or ""
        log.info(
            "voice_agent_dispatched session_id=%s room=%s agent=%s dispatch_id=%s",
            session_id,
            room,
            agent,
            dispatch_id,
        )
        return str(dispatch_id)
    finally:
        await lk.aclose()


def create_participant_token(
    *,
    session_id: str,
    user_id: str,
    display_name: str | None = None,
    defer_greeting: bool = False,
) -> str:
    """
    Mint a participant JWT with explicit agent dispatch in the room config.

    Required when the worker registers with agent_name (explicit dispatch mode).
    Prefer also calling ``dispatch_voice_agent`` so LiveKit retries assignment.
    """
    if not livekit_settings.LIVEKIT_API_KEY or not livekit_settings.LIVEKIT_API_SECRET:
        raise ValueError("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set")

    room = room_name_for_session(session_id)
    room_config = api.RoomConfiguration(
        agents=[_room_agent_dispatch(defer_greeting=defer_greeting)],
    )
    token = (
        api.AccessToken(livekit_settings.LIVEKIT_API_KEY, livekit_settings.LIVEKIT_API_SECRET)
        .with_identity(user_id)
        .with_name(display_name or "SalesNest User")
        .with_grants(
            api.VideoGrants(
                room_join=True,
                room=room,
                can_publish=True,
                can_subscribe=True,
            )
        )
        .with_room_config(room_config)
        .with_ttl(timedelta(seconds=livekit_settings.LIVEKIT_TOKEN_TTL_SEC))
    )
    return token.to_jwt()
