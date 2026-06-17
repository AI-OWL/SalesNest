"""Ingest + webhook routes — gateway, Recall, Twilio."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.config import settings
from app.features.auth.context import AuthContext, require_org

from app.call_capture.analysis.post_call_worker import PostCallWorker
from app.call_capture.bot.recall_adapter import RecallBotAdapter
from app.call_capture.bot.recall_completion import RecallCompletionService
from app.call_capture.contracts import BotJoinRequestV1
from app.call_capture.sessions.repository import UnifiedSessionRepository
from app.call_capture.telephony.twilio_handler import build_stream_twiml, gateway_public_url
from app.features.call_capture.data import CallCaptureData

logger = logging.getLogger(__name__)
router = APIRouter(tags=["call-capture-ingest"])
_repo = UnifiedSessionRepository()
_worker = PostCallWorker()
_recall_completion = RecallCompletionService()
_capture_data = CallCaptureData()


def _verify_gateway_key(x_ingest_key: Optional[str] = Header(None, alias="X-Ingest-Key")) -> None:
    expected = (getattr(settings, "CALL_INGEST_GATEWAY_SECRET", None) or "").strip()
    if not expected:
        if settings.DEBUG:
            return
        raise HTTPException(status_code=503, detail="Ingest gateway not configured")
    if x_ingest_key != expected:
        raise HTTPException(status_code=401, detail="Invalid ingest key")


class CreateLiveSessionRequest(BaseModel):
    channel: str = Field(..., description="video | pstn | whatsapp")
    provider: Optional[str] = None
    client_name: Optional[str] = None
    meeting_url: Optional[str] = None
    external_meeting_id: Optional[str] = None


class CreateLiveSessionResponse(BaseModel):
    session_id: str
    gateway_session_key: str
    gateway_ws_url: str
    state: str


class TranscriptChunkBatch(BaseModel):
    chunks: List[Dict[str, Any]]


class SessionCompletedRequest(BaseModel):
    session_id: str
    gateway_session_key: Optional[str] = None
    ended_at: Optional[str] = None
    chunk_count: Optional[int] = None


class ScheduleBotRequest(BaseModel):
    meeting_url: str
    provider: str = "google_meet"
    title: Optional[str] = None
    client_name: Optional[str] = None


@router.post("/ingest/sessions", response_model=CreateLiveSessionResponse)
async def create_live_session(
    body: CreateLiveSessionRequest,
    auth: AuthContext = Depends(require_org()),
):
    row = _repo.create_live_session(
        organization_id=auth.org_id,
        sales_rep_id=auth.user_id,
        channel=body.channel,
        provider=body.provider,
        client_name=body.client_name,
        meeting_url=body.meeting_url,
        external_meeting_id=body.external_meeting_id,
    )
    gw_base = gateway_public_url()
    return CreateLiveSessionResponse(
        session_id=str(row.id),
        gateway_session_key=row.gateway_session_key or str(row.id),
        gateway_ws_url=f"{gw_base.rstrip('/')}/ingest/{row.gateway_session_key}",
        state=row.state,
    )


@router.post("/ingest/sessions/{session_id}/chunks")
async def append_chunks(
    session_id: UUID,
    body: TranscriptChunkBatch,
    _: None = Depends(_verify_gateway_key),
):
    ok = _repo.append_transcript_chunks(session_id, body.chunks)
    if not ok:
        raise HTTPException(status_code=404, detail="Session not found or not live")
    return {"ok": True, "count": len(body.chunks)}


@router.post("/webhooks/gateway/session-completed")
async def gateway_session_completed(
    body: SessionCompletedRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(_verify_gateway_key),
):
    try:
        sid = UUID(body.session_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail="Invalid session_id") from e
    _repo.mark_processing(sid)
    background_tasks.add_task(_worker.run, sid)
    return {"ok": True, "event": "call.completed", "session_id": body.session_id}


@router.post("/ingest/sessions/{session_id}/schedule-bot")
async def schedule_recall_bot(
    session_id: UUID,
    body: ScheduleBotRequest,
    auth: AuthContext = Depends(require_org()),
):
    row = _repo.get(session_id)
    if not row or row.sales_rep_id != auth.user_id:
        raise HTTPException(status_code=404, detail="Session not found")

    adapter = RecallBotAdapter()
    result = await adapter.schedule_bot(
        BotJoinRequestV1(
            provider=body.provider,
            meeting_url=body.meeting_url,
            title=body.title,
        ),
        session_id=session_id,
    )
    if result.get("bot_id"):
        _repo.set_recall_bot_id(session_id, str(result["bot_id"]))
    return result


@router.post("/ingest/sessions/{session_id}/finalize-from-recall")
async def finalize_session_from_recall(
    session_id: UUID,
    auth: AuthContext = Depends(require_org()),
):
    row = _repo.get(session_id)
    if not row or row.sales_rep_id != auth.user_id:
        raise HTTPException(status_code=404, detail="Session not found")
    return await _recall_completion.finalize_session_from_recall(session_id)


@router.post("/ingest/sessions/sync-my-recall-calls")
async def sync_my_recall_calls(auth: AuthContext = Depends(require_org())):
    """Poll Recall for completed bots and generate insights for the rep's live sessions."""
    return await _recall_completion.sync_rep_sessions(auth.user_id)


@router.post("/webhooks/recall")
async def recall_webhook(request: Request):
    payload = await request.json()
    logger.info("Recall webhook received: event=%s", payload.get("event"))
    return await _recall_completion.handle_recall_webhook(payload)


@router.post("/webhooks/twilio/voice/{session_id}")
async def twilio_voice_webhook(session_id: UUID):
    twiml = build_stream_twiml(
        session_id=str(session_id),
        gateway_ws_base=gateway_public_url(),
    )
    return Response(content=twiml, media_type="application/xml")


@router.post("/webhooks/twilio/voice/incoming")
async def twilio_incoming_voice_webhook(request: Request):
    """
  Public Twilio webhook — no JWT.
  Configure your Twilio number Voice URL to this endpoint.
  Creates a LIVE session for the rep who owns the called number.
  """
    form = await request.form()
    to_number = str(form.get("To") or "")
    from_number = str(form.get("From") or "")
    call_sid = str(form.get("CallSid") or "")

    conn = _capture_data.find_twilio_connection_by_number(to_number)
    if not conn:
        logger.warning("Twilio inbound: no rep mapped for To=%s", to_number)
        twiml = """<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="alice">This number is not configured for call capture.</Say>
  <Hangup/>
</Response>"""
        return Response(content=twiml, media_type="application/xml")

    row = _repo.create_live_session(
        organization_id=conn.organization_id,
        sales_rep_id=conn.profile_id,
        channel="pstn",
        provider="twilio_voice",
        client_name=from_number or None,
        external_meeting_id=call_sid or None,
    )
    twiml = build_stream_twiml(
        session_id=str(row.id),
        gateway_ws_base=gateway_public_url(),
    )
    return Response(content=twiml, media_type="application/xml")
