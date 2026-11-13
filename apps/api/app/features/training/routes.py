"""
Training Session API Routes
"""

import asyncio
import base64
import json
import logging
from typing import List, Optional, Tuple
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.features.auth.context import AuthContext, get_auth_context
from app.features.auth.routes import get_current_user, get_token
from app.features.feedback.background import (
    build_report_snapshot_sync,
    clear_report_card_inflight,
    schedule_report_card_generation,
)
from app.features.feedback.repository import (
    delete_report_card_sync,
    fetch_report_card_sync,
    get_training_session_owner_sync,
    insert_feedback_sync,
)
from app.features.gamification.user_summary import (
    leaderboard_org_id_for_auth,
    leaderboard_top_rows,
    summary_for_auth,
)
from app.features.training.frustration_persist import fetch_frustration_summary_sync
from app.models.session_transcripts import SessionTranscript
from app.services.email_service import send_post_call_notify_email

from . import recordings
from .data import TrainingData
from .dto import TrainingSessionCreate, TrainingSessionResponse
from .engine import TrainingEngine
from .session_access import require_session_read_access, viewer_can_read_user_sessions_async

router = APIRouter()
logger = logging.getLogger(__name__)


def _is_fast_track_session(meta: Optional[dict], session_type: str) -> bool:
    if session_type == "fast_track":
        return True
    if not meta:
        return False
    if meta.get("fast_track") is True:
        return True
    if meta.get("path") == "fast_track":
        return True
    if meta.get("training_path") == "fast_track":
        return True
    return False


@router.get("/fast-track")
async def list_fast_track_sessions(
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Training sessions tagged for the accelerated (fast track) path."""
    engine = TrainingEngine(token=token)
    sessions = await engine.list_sessions(user_id=str(current_user.id), limit=300)
    filtered = [
        s for s in sessions if _is_fast_track_session(s.metadata, s.session_type or "voice")
    ]
    return {"sessions": [s.model_dump(mode="json") for s in filtered]}


class SessionFeedbackBody(BaseModel):
    overall_rating: Optional[int] = None
    ai_realisticness: Optional[str] = None
    difficulty_felt: Optional[str] = None
    improvement_suggestion: Optional[str] = None
    would_recommend: Optional[bool] = None
    voice_quality_rating: Optional[int] = None
    skills_practiced: List[str] = Field(default_factory=list)
    session_mood: Optional[str] = None


class PostCallSkipNotifyBody(BaseModel):
    """Client-reported context for internal email when user skips the feedback form."""

    duration_seconds: int = 0
    persona_name: str = ""
    scenario_title: str = ""


def _duration_from_session(session: TrainingSessionResponse) -> int:
    d = session.duration_seconds if session.duration_seconds is not None else session.duration
    if d is not None:
        try:
            return max(0, int(d))
        except (TypeError, ValueError):
            pass
    return 0


def _scenario_title_from_session(session: TrainingSessionResponse) -> str:
    meta = session.metadata or {}
    if isinstance(meta, dict):
        t = meta.get("scenario_title") or meta.get("title")
        if t:
            return str(t)
    return "Voice practice"


def _feedback_email_lines(body: dict) -> List[Tuple[str, str]]:
    lines: List[Tuple[str, str]] = []
    if body.get("overall_rating") is not None:
        lines.append(("Overall rating (1–5)", str(body["overall_rating"])))
    if body.get("ai_realisticness"):
        lines.append(("AI realisticness", str(body["ai_realisticness"])))
    if body.get("difficulty_felt"):
        lines.append(("Difficulty felt", str(body["difficulty_felt"])))
    if body.get("voice_quality_rating") is not None:
        lines.append(("Voice quality (1–5)", str(body["voice_quality_rating"])))
    skills = body.get("skills_practiced") or []
    if isinstance(skills, list) and skills:
        lines.append(("Skills practiced", ", ".join(str(s) for s in skills)))
    if body.get("session_mood"):
        lines.append(("Session mood", str(body["session_mood"])))
    if body.get("improvement_suggestion"):
        lines.append(("Improvement suggestion", str(body["improvement_suggestion"])[:2000]))
    if body.get("would_recommend") is not None:
        lines.append(("Would recommend", "Yes" if body["would_recommend"] else "No"))
    return lines


@router.get("/sessions", response_model=List[TrainingSessionResponse])
async def list_training_sessions(
    user_id: Optional[str] = None,
    limit: Optional[int] = Query(None, ge=1, le=500),
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """List training sessions for the caller, or for a teammate when the caller is org staff."""
    engine = TrainingEngine(token=token)
    try:
        target_uuid = UUID(str(user_id or auth.user_id))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid user_id")

    if target_uuid != auth.user_id:
        allowed = await viewer_can_read_user_sessions_async(auth, target_uuid)
        if not allowed:
            raise HTTPException(
                status_code=403,
                detail="Not authorized to view this teammate's practice",
            )

    try:
        return await engine.list_sessions(str(target_uuid), limit=limit)
    except Exception:
        logger.exception("list_training_sessions failed for user %s", target_uuid)
        return []


@router.get("/dashboard")
async def training_dashboard(
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
    view: Optional[str] = Query(
        None,
        description="Use `home` for a minimal shell payload (no leaderboard, trimmed fields).",
    ),
):
    """
    Single round-trip for home: recent sessions + gamification summary.
    Pass view=home to avoid over-fetching on post-login shell render.
    """
    uid = str(auth.user_id)
    engine = TrainingEngine(token=token)
    home_view = (view or "").strip().lower() == "home"

    async def recent():
        try:
            return await engine.list_sessions(uid, limit=5)
        except Exception:
            logger.exception("training_dashboard: list_sessions failed for user %s", uid)
            return []

    async def summary_json():
        try:
            from app.features.gamification.user_summary import summary_cached_for_auth

            builder = summary_cached_for_auth if home_view else summary_for_auth
            s = await run_in_threadpool(builder, auth)
            return s.model_dump(mode="json")
        except Exception:
            logger.exception("training_dashboard: gamification summary failed for user %s", uid)
            return None

    if home_view:
        recent_sessions, gamification = await asyncio.gather(recent(), summary_json())
        slim_sessions = []
        for s in recent_sessions:
            d = s.model_dump(mode="json")
            slim_sessions.append(
                {
                    "id": d.get("id"),
                    "session_id": d.get("session_id") or d.get("id"),
                    "lead_id": d.get("lead_id"),
                    "lead_display_name": d.get("lead_display_name"),
                    "lead_company_name": d.get("lead_company_name"),
                    "lead_source": d.get("lead_source"),
                    "metadata": d.get("metadata"),
                    "overall_score": d.get("overall_score"),
                    "score": d.get("score"),
                    "created_at": d.get("created_at"),
                    "started_at": d.get("started_at"),
                    "duration_seconds": d.get("duration_seconds"),
                    "duration": d.get("duration"),
                    "status": d.get("status"),
                }
            )
        slim_gamification = None
        if isinstance(gamification, dict):
            slim_gamification = {
                "user_id": gamification.get("user_id"),
                "xp_total": gamification.get("xp_total"),
                "streak_current": gamification.get("streak_current"),
                "streak_ends_at": gamification.get("streak_ends_at"),
            }
        return {
            "recent_sessions": slim_sessions,
            "gamification": slim_gamification,
        }

    async def top_board():
        try:
            board_org_id = leaderboard_org_id_for_auth(auth)
            return await run_in_threadpool(leaderboard_top_rows, 3, board_org_id)
        except Exception:
            logger.exception("training_dashboard: leaderboard failed for user %s", uid)
            return []

    recent_sessions, gamification, leaderboard_top = await asyncio.gather(
        recent(), summary_json(), top_board()
    )
    return {
        "recent_sessions": [s.model_dump(mode="json") for s in recent_sessions],
        "gamification": gamification,
        "leaderboard_top": leaderboard_top,
    }


@router.post("/sessions", response_model=TrainingSessionResponse)
async def create_training_session(
    session: TrainingSessionCreate,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Start a new training session"""
    engine = TrainingEngine(token=token)
    # Override user_id with current user
    session.user_id = current_user.id
    return await engine.create_session(session)


class TranscriptAnalysisBody(BaseModel):
    transcript_text: str = ""
    title: Optional[str] = None
    customer_name: Optional[str] = None
    rep_speaker: Optional[str] = None


def _transcript_upload_http(exc: Exception) -> HTTPException:
    from .transcript_upload import TranscriptUploadError

    if isinstance(exc, TranscriptUploadError):
        return HTTPException(
            status_code=exc.status_code,
            detail={"message": exc.message, **exc.payload},
        )
    raise exc


@router.post("/transcript-analysis/preview")
def preview_transcript_analysis(
    body: TranscriptAnalysisBody,
    current_user=Depends(get_current_user),
):
    """Detect speakers in a pasted transcript before the rep starts analysis."""
    from .transcript_upload import TranscriptUploadError, preview_transcript

    try:
        return preview_transcript(body.transcript_text)
    except TranscriptUploadError as exc:
        raise _transcript_upload_http(exc) from exc


@router.post("/transcript-analysis/preview-file")
async def preview_transcript_file(
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
):
    """Extract text from an uploaded transcript file and detect speakers."""
    from .transcript_upload import TranscriptUploadError, extract_upload_text, preview_transcript

    raw = await file.read()
    try:
        text = extract_upload_text(file.filename or "", raw, file.content_type or "")
        preview = preview_transcript(text)
    except TranscriptUploadError as exc:
        raise _transcript_upload_http(exc) from exc
    return {**preview, "transcript_text": text}


@router.post("/transcript-analysis")
async def analyze_uploaded_transcript(
    body: TranscriptAnalysisBody,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Save an uploaded call transcript and run the same post-call scoring
    used after a Training Hub practice call.
    """
    from app.features.feedback.background import schedule_report_card_generation
    from app.features.scoring.background import schedule_score_session

    from .transcript_upload import (
        TranscriptUploadError,
        other_speaker_name,
        persist_uploaded_call,
        turns_for_analysis,
    )

    try:
        turns, preview = await turns_for_analysis(body.transcript_text, body.rep_speaker)
    except TranscriptUploadError as exc:
        raise _transcript_upload_http(exc) from exc
    if not turns or preview.get("needs_rep_speaker"):
        return {**preview, "needs_rep_speaker": True, "session_id": None}

    customer = (body.customer_name or "").strip() or other_speaker_name(turns, "Customer")
    session_id = persist_uploaded_call(
        user_id=str(auth.user_id),
        turns=turns,
        title=(body.title or "").strip(),
        customer_name=customer,
        organization_id=str(auth.org_id) if auth.org_id else None,
    )
    schedule_score_session(session_id)
    schedule_report_card_generation(session_id)
    return {"session_id": session_id, "needs_rep_speaker": False}


class CallLabelBody(BaseModel):
    title: str = ""
    customer_name: Optional[str] = None


@router.patch("/sessions/{session_id}/call-label")
async def rename_uploaded_call(
    session_id: str,
    body: CallLabelBody,
    current_user=Depends(get_current_user),
):
    """Rename a saved transcript analysis so history stays recognizable."""
    data = TrainingData()
    session = await data.get_session_by_id(session_id)
    if not session or str(session.user_id) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Session not found")
    meta = session.metadata if isinstance(session.metadata, dict) else {}
    if meta.get("mode") != "uploaded_call":
        raise HTTPException(
            status_code=400, detail="Only uploaded call reviews can be renamed here"
        )
    title = body.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Enter a call name")
    patch: dict = {"scenario_title": title, "title": title}
    customer = (body.customer_name or "").strip()
    if customer:
        patch["prospect_name"] = customer
    ok = TrainingData.merge_session_metadata(session_id, patch)
    if not ok:
        raise HTTPException(status_code=500, detail="Could not save the name")
    return {"ok": True, "title": title, "customer_name": customer or meta.get("prospect_name")}


@router.get("/sessions/{session_id}/analysis.pdf")
async def download_analysis_pdf(
    session_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Download the saved post-call analysis as a PDF."""
    from app.features.scoring.engine import ScoringEngine

    from .analysis_pdf import build_analysis_pdf

    data = TrainingData()
    session = await data.get_session_by_id(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    await require_session_read_access(auth, UUID(str(session.user_id)))

    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)
    scores = await engine.get_session_scores(session_id)
    if not scores:
        raise HTTPException(status_code=409, detail="Analysis is not ready yet")

    transcript = await data.get_session_transcript(session_id)
    lines: List[str] = []
    for entry in (transcript or {}).get("transcript") or []:
        role = entry.get("role") or ""
        speaker = "You" if role == "user" else "Customer"
        text = str(entry.get("content") or entry.get("text") or "").strip()
        if text:
            lines.append(f"{speaker}: {text}")

    meta = session.metadata if isinstance(session.metadata, dict) else {}
    metrics = scores.metrics if isinstance(scores.metrics, dict) else {}
    coaching = (
        metrics.get("user_turn_coaching")
        if isinstance(metrics.get("user_turn_coaching"), list)
        else []
    )
    objection_details = []
    if scores.objections and scores.objections.details:
        objection_details = [item.model_dump() for item in scores.objections.details]
    pdf = build_analysis_pdf(
        title=str(meta.get("scenario_title") or "Call analysis"),
        customer=str(meta.get("prospect_name") or session.persona_name or "Customer"),
        scores=scores.scores.model_dump(),
        strengths=scores.strengths or [],
        improvements=scores.improvements or [],
        next_steps=scores.next_steps or [],
        what_happened=str(metrics.get("what_happened") or ""),
        coaching=coaching,
        objections=objection_details,
        transcript_lines=lines,
    )
    filename = f"call-analysis-{session_id}.pdf"
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


async def _recording_session_for(
    session_id: str, auth: AuthContext, *, owner_only: bool
) -> recordings.RecordingSession:
    session = await run_in_threadpool(recordings.load_recording_session, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found")
    if owner_only:
        allowed = session.owner_id == auth.user_id
    else:
        allowed = recordings.can_listen(
            viewer_id=auth.user_id,
            viewer_is_admin=auth.is_admin,
            viewer_org_ids={o for o in (auth.org_id, auth.home_org_id) if o},
            session=session,
        )
    if not allowed:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@router.post("/sessions/{session_id}/recording/start")
async def start_session_recording(
    session_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Browser started recording the call; stamp the server clock as the recording's 0:00."""
    session = await _recording_session_for(session_id, auth, owner_only=True)
    started = await run_in_threadpool(recordings.mark_recording_started, session.session_id)
    return {"ok": True, "server_started_at_ms": started}


@router.put("/sessions/{session_id}/recording")
async def upload_session_recording(
    session_id: str,
    request: Request,
    duration_ms: Optional[int] = Query(None, ge=0),
    client_started_at_ms: Optional[int] = Query(None, ge=0),
    auth: AuthContext = Depends(get_auth_context),
):
    """Save the practice-call audio (rep + AI customer) the browser recorded."""
    session = await _recording_session_for(session_id, auth, owner_only=True)
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > recordings.MAX_RECORDING_BYTES:
        raise HTTPException(status_code=413, detail="The recording is too large to save.")
    body = await request.body()
    try:
        info = await run_in_threadpool(
            recordings.save_recording,
            session,
            body,
            request.headers.get("content-type") or "",
            duration_ms=duration_ms,
            client_started_at_ms=client_started_at_ms,
        )
    except recordings.RecordingError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return {"ok": True, "size_bytes": info["size_bytes"], "duration_ms": info["duration_ms"]}


@router.get("/sessions/{session_id}/recording")
async def get_session_recording(
    session_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Recording status, per-line timeline, and objection moments for the replay player."""
    session = await _recording_session_for(session_id, auth, owner_only=False)
    return await run_in_threadpool(recordings.load_replay, session)


@router.get("/sessions/{session_id}/recording/audio")
async def get_session_recording_audio(
    session_id: str,
    request: Request,
    auth: AuthContext = Depends(get_auth_context),
):
    """Stream the saved practice-call audio (supports byte ranges for seeking)."""
    session = await _recording_session_for(session_id, auth, owner_only=False)
    info = recordings.recording_info(session.metadata)
    if info is None:
        raise HTTPException(status_code=404, detail="No recording for this call")
    data = await run_in_threadpool(recordings.read_recording_bytes, info)
    if not data:
        raise HTTPException(status_code=404, detail="No recording for this call")

    media_type = str(info.get("content_type") or "audio/webm")
    headers = {"Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600"}
    total = len(data)
    range_header = request.headers.get("range") or ""
    if range_header.startswith("bytes="):
        start_raw, _, end_raw = range_header[6:].split(",", 1)[0].partition("-")
        try:
            if start_raw:
                start = int(start_raw)
                end = int(end_raw) if end_raw else total - 1
            else:
                start = max(0, total - int(end_raw))
                end = total - 1
        except ValueError:
            start, end = 0, total - 1
        if start >= total or start > end:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{total}"})
        end = min(end, total - 1)
        return Response(
            content=data[start : end + 1],
            status_code=206,
            media_type=media_type,
            headers={**headers, "Content-Range": f"bytes {start}-{end}/{total}"},
        )
    return Response(content=data, media_type=media_type, headers=headers)


@router.get("/sessions/{session_id}", response_model=TrainingSessionResponse)
async def get_training_session(
    session_id: str,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Get a specific training session by ID"""
    engine = TrainingEngine(token=token)
    session = await engine.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Training session not found")
    await require_session_read_access(auth, UUID(str(session.user_id)))
    return session


@router.post("/sessions/{session_id}/complete")
async def complete_training_session(
    session_id: str,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Mark a training session as completed and calculate scores"""
    engine = TrainingEngine(token=token)
    session = await engine.get_session(session_id)
    if not session or str(session.user_id) != str(auth.user_id):
        raise HTTPException(status_code=404, detail="Training session not found")
    success = await engine.complete_session(session_id)
    if not success:
        raise HTTPException(status_code=404, detail="Training session not found")
    return {"message": "Training session completed successfully"}


@router.post("/sessions/{session_id}/abandon")
async def abandon_training_session(
    session_id: str,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Drop a session that never became a real call (preview/cancel before connect)."""
    engine = TrainingEngine(token=token)
    session = await engine.get_session(session_id)
    if not session or str(session.user_id) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Training session not found")
    status = str(session.status or "").lower()
    if status != "in_progress":
        return {"ok": True, "status": session.status}
    success = await engine.abandon_session(session_id)
    if not success:
        raise HTTPException(status_code=404, detail="Training session not found")
    return {"ok": True, "status": "abandoned"}


@router.get("/sessions/{session_id}/transcript")
async def get_session_transcript(
    session_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Get the conversation transcript for a training session"""
    logger.info(
        "training.transcript.fetch_start session_id=%s user_id=%s",
        session_id,
        auth.user_id,
    )

    try:
        from app.database import get_db_session
        from app.models.session_transcripts import SessionTranscript

        session_uuid = UUID(session_id)

        # Get session to verify ownership using TrainingData
        data = TrainingData()
        session = await data.get_session_by_id(session_id)

        if not session:
            raise HTTPException(status_code=404, detail="Session not found")

        await require_session_read_access(auth, UUID(str(session.user_id)))

        def _load_messages() -> list:
            with get_db_session() as db:
                transcript_records = (
                    db.query(SessionTranscript)
                    .filter(SessionTranscript.session_id == session_uuid)
                    .order_by(SessionTranscript.timestamp.asc())
                    .all()
                )
                out = []
                for record in transcript_records:
                    speaker_raw = str(record.speaker or "").strip().lower()
                    role = "user" if speaker_raw in ("user", "rep", "salesrep") else "assistant"
                    text = (record.message or "").strip()
                    if not text:
                        continue
                    out.append(
                        {
                            "id": str(record.id),
                            "speaker": "user" if role == "user" else "ai",
                            "role": role,
                            "text": text,
                            "content": text,
                            "message": text,
                            "timestamp": (
                                record.timestamp.isoformat() if record.timestamp else None
                            ),
                            "audio_url": record.audio_url,
                            "metadata": record.transcript_metadata or {},
                        }
                    )
                return out

        messages = await run_in_threadpool(_load_messages)

        duration_seconds = 0
        if len(messages) >= 2:
            from datetime import datetime

            first_time = datetime.fromisoformat(messages[0]["timestamp"])
            last_time = datetime.fromisoformat(messages[-1]["timestamp"])
            duration_seconds = int((last_time - first_time).total_seconds())

        response_data = {
            "session_id": session_id,
            "transcript": messages,
            "duration_seconds": duration_seconds,
            "created_at": (session.created_at if hasattr(session, "created_at") else None),
        }
        logger.info(
            "training.transcript.fetch_done session_id=%s user_id=%s message_count=%s duration_seconds=%s",
            session_id,
            auth.user_id,
            len(messages),
            duration_seconds,
        )
        return response_data

    except HTTPException:
        raise
    except ValueError as e:
        logger.warning(
            "training.transcript.invalid_uuid session_id=%s error=%s",
            session_id,
            e,
        )
        raise HTTPException(status_code=400, detail="Invalid session ID")
    except Exception as e:
        logger.exception("training.transcript.fetch_failed session_id=%s", session_id)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/sessions/{session_id}/feedback")
async def submit_session_feedback(
    session_id: str,
    payload: SessionFeedbackBody,
    background_tasks: BackgroundTasks,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Persist optional post-call feedback; never blocks report card generation."""
    engine = TrainingEngine(token=token)
    session = await engine.get_session(session_id)
    if not session or str(session.user_id) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Session not found")
    body = payload.model_dump(exclude_none=False)
    try:
        feedback_id = await run_in_threadpool(
            insert_feedback_sync, session_id, str(current_user.id), body
        )
    except Exception:
        logger.exception("feedback: insert failed session_id=%s", session_id)
        raise HTTPException(
            status_code=500,
            detail="Could not save feedback. Your report card can still load.",
        )

    dur = _duration_from_session(session)
    stitle = _scenario_title_from_session(session)
    pname = session.persona_name or "AI Persona"
    email_lines = _feedback_email_lines(body)
    uid = session_id
    uemail = current_user.email or ""
    uname = getattr(current_user, "full_name", "") or ""

    async def _notify_internal() -> None:
        def _send() -> None:
            send_post_call_notify_email(
                to_email=settings.POST_CALL_NOTIFY_EMAIL,
                session_id=uid,
                user_email=uemail,
                user_name=uname,
                duration_seconds=dur,
                persona_name=pname,
                scenario_title=stitle,
                skipped_feedback=False,
                feedback_lines=email_lines,
            )

        await run_in_threadpool(_send)

    background_tasks.add_task(_notify_internal)
    return {"status": "saved", "feedback_id": feedback_id}


@router.post("/sessions/{session_id}/post-call-skip-notify")
async def post_call_skip_notify(
    session_id: str,
    body: PostCallSkipNotifyBody,
    background_tasks: BackgroundTasks,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Internal notify when user skips feedback (no DB row). Session must belong to caller."""
    engine = TrainingEngine(token=token)
    session = await engine.get_session(session_id)
    if not session or str(session.user_id) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Session not found")

    dur = max(0, int(body.duration_seconds or 0))
    if dur <= 0:
        dur = _duration_from_session(session)
    stitle = (body.scenario_title or "").strip() or _scenario_title_from_session(session)
    pname = (body.persona_name or "").strip() or (session.persona_name or "AI Persona")
    uid = session_id
    uemail = current_user.email or ""
    uname = getattr(current_user, "full_name", "") or ""

    async def _notify_skip() -> None:
        def _send() -> None:
            send_post_call_notify_email(
                to_email=settings.POST_CALL_NOTIFY_EMAIL,
                session_id=uid,
                user_email=uemail,
                user_name=uname,
                duration_seconds=dur,
                persona_name=pname,
                scenario_title=stitle,
                skipped_feedback=True,
                feedback_lines=None,
            )

        await run_in_threadpool(_send)

    background_tasks.add_task(_notify_skip)
    return {"ok": True}


@router.get("/sessions/{session_id}/report-card/status")
async def report_card_ready(
    session_id: str,
    current_user=Depends(get_current_user),
):
    # Use lightweight owner lookup — not TrainingEngine.get_session (full ORM + joins can fail on
    # schema drift and return None, breaking reports even when the row exists).
    owner = await run_in_threadpool(get_training_session_owner_sync, session_id)
    if not owner or str(owner[0]) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Session not found")
    report_data = await run_in_threadpool(fetch_report_card_sync, session_id)
    return {"ready": report_data is not None}


@router.post("/sessions/{session_id}/report-card/regenerate")
async def regenerate_session_report_card(
    session_id: str,
    current_user=Depends(get_current_user),
):
    """
    Delete the stored report row (if any) and schedule a fresh full generation.
    Use after fixes to OpenAI config or to replace an old placeholder report.
    """
    owner = await run_in_threadpool(get_training_session_owner_sync, session_id)
    if not owner or str(owner[0]) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Session not found")
    await run_in_threadpool(delete_report_card_sync, session_id)
    clear_report_card_inflight(session_id)
    schedule_report_card_generation(session_id)
    return {
        "ok": True,
        "message": "Full report generation scheduled. Wait a few seconds and refresh this page.",
    }


@router.get("/sessions/{session_id}/report-card")
async def get_session_report_card(
    session_id: str,
    current_user=Depends(get_current_user),
):
    """Return persisted report card, generating on demand if missing."""
    owner = await run_in_threadpool(get_training_session_owner_sync, session_id)
    if not owner or str(owner[0]) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Session not found")

    report_data = await run_in_threadpool(fetch_report_card_sync, session_id)
    if report_data:
        try:
            fs = await run_in_threadpool(fetch_frustration_summary_sync, session_id)
            if fs:
                report_data["frustration_summary"] = fs
        except Exception:
            logger.exception(
                "report_card: frustration_summary attach failed session_id=%s", session_id
            )
        report_data["full_report_pending"] = False
        report_data["report_source"] = "persisted"
        return report_data

    # Background LLM report — never block on generation. Return an immediate heuristic snapshot
    # (200 + JSON). Do not return 503 for "still generating" — older clients retried forever.
    schedule_report_card_generation(session_id)
    try:
        snap = await run_in_threadpool(build_report_snapshot_sync, session_id)
    except Exception:
        logger.exception("get_session_report_card: snapshot build failed session_id=%s", session_id)
        snap = None
    if not snap:
        raise HTTPException(status_code=404, detail="Session not found")
    fs = await run_in_threadpool(fetch_frustration_summary_sync, session_id)
    if fs and not snap.get("frustration_summary"):
        snap["frustration_summary"] = fs
    return snap
