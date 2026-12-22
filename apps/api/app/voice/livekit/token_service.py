"""Mint LiveKit room access tokens and dispatch the voice agent."""

from __future__ import annotations

import json
from datetime import timedelta

from livekit import api

from app.voice.livekit.agent_name import resolved_livekit_agent_name
from app.voice.livekit.config import livekit_settings


def room_name_for_session(session_id: str) -> str:
    prefix = (livekit_settings.VOICE_ROOM_PREFIX or "salesnest").strip()
    return f"{prefix}-{session_id}"


def _agent_name() -> str:
    return resolved_livekit_agent_name()


def _room_agent_dispatch(
    *,
    defer_greeting: bool = False,
    call_setup: dict | None = None,
    setup_hash: str | None = None,
) -> api.RoomAgentDispatch:
    payload: dict = {}
    if defer_greeting:
        payload["defer_greeting"] = True
    if call_setup:
        payload["call_setup"] = call_setup
    if setup_hash:
        payload["setup_hash"] = setup_hash
    metadata = json.dumps(payload, separators=(",", ":")) if payload else ""
    return api.RoomAgentDispatch(
        agent_name=_agent_name(),
        metadata=metadata,
    )


def create_participant_token(
    *,
    session_id: str,
    user_id: str,
    display_name: str | None = None,
    defer_greeting: bool = False,
    call_setup: dict | None = None,
    setup_hash: str | None = None,
) -> str:
    """
    Mint a participant JWT with explicit agent dispatch in the room config.

    Required when the worker registers with agent_name (explicit dispatch mode).
    """
    if not livekit_settings.LIVEKIT_API_KEY or not livekit_settings.LIVEKIT_API_SECRET:
        raise ValueError("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set")

    room = room_name_for_session(session_id)
    room_config = api.RoomConfiguration(
        agents=[
            _room_agent_dispatch(
                defer_greeting=defer_greeting,
                call_setup=call_setup,
                setup_hash=setup_hash,
            )
        ],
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
