"""LiveKit voice routes — token minting + internal agent hooks."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query

from app.features.auth import AuthContext, get_auth_context
from app.features.auth.routes import get_token
from app.features.training.engine import TrainingEngine
from app.features.training.voice_persona_bridge import (
    persist_voice_transcript_to_db,
    prepare_human_agent_session,
)
from app.voice.livekit.config import livekit_settings
from app.voice.livekit.schemas import (
    LiveKitCompleteRequest,
    LiveKitCompleteResponse,
    LiveKitTokenResponse,
)
from app.voice.livekit.session_bridge import build_agent_config_for_session
from app.voice.livekit.token_service import (
    create_participant_token,
    dispatch_voice_agent,
    room_name_for_session,
)

log = logging.getLogger(__name__)

router = APIRouter(prefix="/voice/livekit", tags=["Voice — LiveKit"])


def _require_agent_secret(x_voice_agent_secret: Optional[str] = Header(None)) -> None:
    expected = (livekit_settings.VOICE_AGENT_INTERNAL_SECRET or "").strip()
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="VOICE_AGENT_INTERNAL_SECRET not configured on API",
        )
    if (x_voice_agent_secret or "").strip() != expected:
        raise HTTPException(status_code=401, detail="Invalid voice agent secret")


@router.post("/sessions/{session_id}/token", response_model=LiveKitTokenResponse)
async def mint_livekit_token(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
    defer_greeting: bool = Query(False, description="Ringing UX — agent waits for pickup"),
):
    """Mint a LiveKit room token for the signed-in user to join a training voice session."""
    sid = str(session_id)
    prep = await prepare_human_agent_session(sid, token, defer_greeting=defer_greeting)
    if not prep.get("ok"):
        raise HTTPException(status_code=403, detail=prep.get("error") or "Session access denied")

    if not livekit_settings.LIVEKIT_URL:
        raise HTTPException(status_code=503, detail="LIVEKIT_URL not configured")

    try:
        lk_token = create_participant_token(
            session_id=sid,
            user_id=str(auth.user_id),
            display_name=prep.get("persona_display_name"),
            defer_greeting=defer_greeting,
        )
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e

    # Best-effort explicit dispatch — token room config alone is not enough when the
    # single voice worker briefly reports unavailable under CPU load.
    try:
        await dispatch_voice_agent(sid, defer_greeting=defer_greeting)
    except Exception as exc:
        log.warning(
            "voice_agent_dispatch_failed session_id=%s error=%s",
            sid,
            exc,
            exc_info=True,
        )

    meta = prep.get("session_metadata") or {}
    return LiveKitTokenResponse(
        session_id=sid,
        room_name=room_name_for_session(sid),
        livekit_url=livekit_settings.LIVEKIT_URL.rstrip("/"),
        token=lk_token,
        persona_name=prep.get("persona_display_name"),
        call_direction=meta.get("call_direction"),
        training_case=meta.get("training_case"),
        defer_greeting=defer_greeting,
    )


@router.post("/sessions/{session_id}/redispatch")
async def redispatch_voice_agent(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
    defer_greeting: bool = Query(False),
):
    """
    Ask LiveKit again to assign the voice worker to this session's room.

    Used by the client after an agent-join timeout so a second attempt does not
    wait forever on a discarded first dispatch.
    """
    sid = str(session_id)
    prep = await prepare_human_agent_session(sid, token, defer_greeting=defer_greeting)
    if not prep.get("ok"):
        raise HTTPException(status_code=403, detail=prep.get("error") or "Session access denied")
    if not livekit_settings.LIVEKIT_URL:
        raise HTTPException(status_code=503, detail="LIVEKIT_URL not configured")
    try:
        dispatch_id = await dispatch_voice_agent(sid, defer_greeting=defer_greeting)
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except Exception as e:
        log.exception("voice_agent_redispatch_failed session_id=%s", sid)
        raise HTTPException(
            status_code=503,
            detail="Voice worker could not be dispatched. It may be offline or restarting — try again in a moment.",
        ) from e
    return {
        "ok": True,
        "session_id": sid,
        "room_name": room_name_for_session(sid),
        "dispatch_id": dispatch_id,
    }


@router.get("/internal/sessions/{session_id}/agent-config")
async def internal_agent_config(
    session_id: UUID,
    defer_greeting: bool = Query(False),
    _: None = Depends(_require_agent_secret),
):
    """Worker-only: persona + system prompt for the LiveKit agent."""
    out = await build_agent_config_for_session(str(session_id), defer_greeting=defer_greeting)
    if not out.get("ok"):
        raise HTTPException(status_code=404, detail=out.get("error") or "Not found")
    return out


@router.post(
    "/internal/sessions/{session_id}/complete",
    response_model=LiveKitCompleteResponse,
)
async def internal_session_complete(
    session_id: UUID,
    body: LiveKitCompleteRequest,
    _: None = Depends(_require_agent_secret),
):
    """Worker-only: persist transcript, score, and mark session complete."""
    sid = str(session_id)
    entries = body.transcript or []

    if entries:
        persist_voice_transcript_to_db(sid, entries)

    try:
        from app.features.feedback.background import schedule_report_card_generation

        schedule_report_card_generation(sid)
    except Exception as exc:
        log.warning("report_card.schedule_skip session_id=%s error=%s", sid, exc)

    try:
        engine = TrainingEngine(token=None)
        await engine.complete_session(sid, duration_seconds=body.duration_sec)
    except Exception as exc:
        log.warning("session.complete_skip session_id=%s error=%s", sid, exc)

    return LiveKitCompleteResponse(
        ok=True, session_id=sid, summary={"duration_sec": body.duration_sec}
    )
