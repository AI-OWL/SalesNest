"""LiveKit voice routes — token minting + internal agent hooks."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from starlette.concurrency import run_in_threadpool

from app.features.auth import AuthContext, get_auth_context
from app.features.auth.routes import get_token
from app.features.training.engine import TrainingEngine
from app.features.training.voice_persona_bridge import (
    coerce_training_session_metadata,
    persist_voice_transcript_to_db,
    prepare_human_agent_session,
)
from app.voice.livekit.config import livekit_settings
from app.voice.livekit.schemas import (
    LiveKitCompleteRequest,
    LiveKitCompleteResponse,
    LiveKitTokenResponse,
    PracticeCoachHintRequest,
    PracticeCoachHintResponse,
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
    from app.voice.ambient_setting import resolve_ambient_setting

    return LiveKitTokenResponse(
        session_id=sid,
        room_name=room_name_for_session(sid),
        livekit_url=livekit_settings.LIVEKIT_URL.rstrip("/"),
        token=lk_token,
        persona_name=prep.get("persona_display_name"),
        call_direction=meta.get("call_direction"),
        training_case=meta.get("training_case"),
        scenario_title=meta.get("scenario_title") or meta.get("title"),
        ambient_setting=resolve_ambient_setting(meta),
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
    "/internal/sessions/{session_id}/practice-coach-hint",
    response_model=PracticeCoachHintResponse,
)
async def internal_practice_coach_hint(
    session_id: UUID,
    body: PracticeCoachHintRequest,
    _: None = Depends(_require_agent_secret),
):
    """Worker-only: unscored coach hint after a rep turn (hatch_module_practice only)."""
    sid = str(session_id)
    rep_line = (body.rep_line or "").strip()
    if not rep_line:
        return PracticeCoachHintResponse(hint=None, turn_index=body.turn_index)

    engine = TrainingEngine(token=None)
    try:
        session_row = await engine.get_session(sid)
    except Exception as exc:
        log.warning("practice_coach.session_load_skip session_id=%s error=%s", sid, exc)
        return PracticeCoachHintResponse(hint=None, turn_index=body.turn_index)

    if not session_row:
        return PracticeCoachHintResponse(hint=None, turn_index=body.turn_index)

    meta = coerce_training_session_metadata(session_row)
    if str(meta.get("mode") or "") != "hatch_module_practice":
        return PracticeCoachHintResponse(hint=None, turn_index=body.turn_index)

    pattern = meta.get("practice_response_pattern") or []
    if not isinstance(pattern, list):
        pattern = []
    pattern = [str(x).strip() for x in pattern if str(x).strip()]

    from app.features.hatch_learning.module_practice_coach import (
        fallback_practice_coach_hint,
        generate_practice_coach_hint,
    )

    try:
        hint = await generate_practice_coach_hint(
            rep_line=rep_line,
            transcript=body.transcript or [],
            response_pattern=pattern,
            module_title=str(meta.get("module_title") or ""),
            scenario_brief=str(meta.get("scenario_brief") or ""),
            turn_index=body.turn_index,
        )
    except Exception as exc:
        log.warning("practice_coach.generate_skip session_id=%s error=%s", sid, exc)
        hint = ""

    if not hint:
        hint = fallback_practice_coach_hint(
            turn_index=body.turn_index,
            response_pattern=pattern,
        )
    if not hint:
        return PracticeCoachHintResponse(hint=None, turn_index=body.turn_index)

    try:
        from app.features.training.data import TrainingData

        prior = meta.get("practice_coach_hints")
        rows = list(prior) if isinstance(prior, list) else []
        rows.append({"turn_index": body.turn_index, "content": hint})
        TrainingData.merge_session_metadata(sid, {"practice_coach_hints": rows[-24:]})
    except Exception as exc:
        log.warning("practice_coach.metadata_skip session_id=%s error=%s", sid, exc)

    return PracticeCoachHintResponse(hint=hint, turn_index=body.turn_index)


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

    await run_in_threadpool(persist_voice_transcript_to_db, sid, entries)

    session_mode = ""
    try:
        session_row = await engine.get_session(sid)
        if session_row:
            session_mode = str(coerce_training_session_metadata(session_row).get("mode") or "")
    except Exception as exc:
        log.warning("session.mode_read_skip session_id=%s error=%s", sid, exc)

    if session_mode == "hatch_module_practice":
        try:
            await engine.complete_session(
                sid,
                duration_seconds=body.duration_sec,
            )
        except Exception as exc:
            log.warning("session.complete_skip session_id=%s error=%s", sid, exc)
        turn_count = sum(
            1 for e in entries if isinstance(e, dict) and (e.get("role") or "").strip() == "user"
        )
        return LiveKitCompleteResponse(
            ok=True,
            session_id=sid,
            summary={
                "duration_sec": body.duration_sec,
                "practice_only": True,
                "turn_count": turn_count,
            },
        )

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
