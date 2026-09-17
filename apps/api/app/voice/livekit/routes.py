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
    LiveKitEmotionTurnRequest,
    LiveKitEmotionTurnResponse,
    LiveKitTokenResponse,
)
from app.voice.livekit.session_bridge import build_agent_config_for_session
from app.voice.livekit.token_service import create_participant_token, room_name_for_session
from app.voice.livekit.transcript import transcript_has_speech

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
    "/internal/sessions/{session_id}/emotion-turn",
    response_model=LiveKitEmotionTurnResponse,
)
async def internal_emotion_turn(
    session_id: UUID,
    body: LiveKitEmotionTurnRequest,
    _: None = Depends(_require_agent_secret),
):
    """
    Worker-only: classify the latest rep utterance and update buyer emotional_state.

    Called from on_user_turn_completed before generating the buyer reply when latency
    allows; the worker falls back to one-turn-behind injection on timeout.
    """
    from app.voice.livekit.emotion_turn import process_emotion_turn

    out = await process_emotion_turn(
        str(session_id),
        user_text=body.user_text,
        recent_history=body.recent_history,
        buyer_text=body.buyer_text,
    )
    if not out.get("ok"):
        return LiveKitEmotionTurnResponse(ok=False, error=out.get("error") or "emotion_turn_failed")
    return LiveKitEmotionTurnResponse(
        **{k: v for k, v in out.items() if k in LiveKitEmotionTurnResponse.model_fields}
    )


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
    engine = TrainingEngine(token=None)

    if not transcript_has_speech(entries):
        try:
            await engine.abandon_session(sid)
        except Exception as exc:
            log.warning("session.abandon_skip session_id=%s error=%s", sid, exc)
        return LiveKitCompleteResponse(
            ok=True, session_id=sid, summary={"duration_sec": body.duration_sec, "abandoned": True}
        )

    try:
        existing = await engine.get_session(sid)
        if existing and str(existing.status or "").lower() == "abandoned":
            return LiveKitCompleteResponse(
                ok=True,
                session_id=sid,
                summary={"duration_sec": body.duration_sec, "abandoned": True},
            )
    except Exception as exc:
        log.warning("session.abandon_check_skip session_id=%s error=%s", sid, exc)

    if body.emotion_summary:
        try:
            from app.voice.livekit.emotion_turn import persist_emotion_summary_from_complete

            persist_emotion_summary_from_complete(sid, emotion_summary=body.emotion_summary)
        except Exception as exc:
            log.warning("emotion_summary.persist_skip session_id=%s error=%s", sid, exc)

    persist_voice_transcript_to_db(sid, entries)

    try:
        from app.features.feedback.background import schedule_report_card_generation
        from app.features.scoring.background import schedule_score_session

        # Score first so report-card can read session_scores when ready.
        schedule_score_session(sid)
        schedule_report_card_generation(sid)
    except Exception as exc:
        log.warning("post_call.schedule_skip session_id=%s error=%s", sid, exc)

    try:
        await engine.complete_session(sid, duration_seconds=body.duration_sec)
    except Exception as exc:
        log.warning("session.complete_skip session_id=%s error=%s", sid, exc)

    return LiveKitCompleteResponse(
        ok=True, session_id=sid, summary={"duration_sec": body.duration_sec}
    )
