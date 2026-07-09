"""
Training Session API Routes
"""

import asyncio
import base64
import json
import logging
from typing import List, Optional, Tuple

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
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
from app.features.gamification.dto import GamificationSummary
from app.features.gamification.user_summary import (
    build_gamification_summary,
    leaderboard_top_rows,
    streak_ends_at_iso,
)
from app.features.training.frustration_persist import fetch_frustration_summary_sync
from app.models.session_transcripts import SessionTranscript
from app.services.email_service import send_post_call_notify_email

from .data import TrainingData
from .dto import TrainingSessionCreate, TrainingSessionResponse
from .engine import TrainingEngine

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
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """List training sessions, optionally filtered by user and limited (e.g. home widget)."""
    engine = TrainingEngine(token=token)
    # If user_id not provided, use current user
    if not user_id:
        user_id = current_user.id
    return await engine.list_sessions(str(user_id), limit=limit)


@router.get("/dashboard")
async def training_dashboard(
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """
    Single round-trip for home: recent sessions + gamification summary + top leaderboard rows.
    Heavy DB work runs in a thread pool; sessions list stays async on the training engine.
    """
    uid = str(auth.user_id)
    org_id = str(auth.org_id) if auth.org_id else None
    engine = TrainingEngine(token=token)

    async def recent():
        try:
            return await engine.list_sessions(uid, limit=5)
        except Exception:
            logger.exception("training_dashboard: list_sessions failed for user %s", uid)
            return []

    async def summary_json():
        try:
            s = await run_in_threadpool(build_gamification_summary, uid)
            if org_id and auth.role == "salesrep":
                from app.features.gamification.data import GamificationData

                team_rank = GamificationData().get_user_team_rank_by_xp(uid, org_id)
                s = s.model_copy(update={"rank": team_rank})
            return s.model_dump(mode="json")
        except Exception:
            logger.exception("training_dashboard: gamification summary failed for user %s", uid)
            return GamificationSummary(
                user_id=uid,
                xp_total=0,
                level=1,
                xp_in_level=0,
                xp_to_next=100,
                streak_current=0,
                streak_longest=0,
                total_sessions=0,
                average_score=0,
                best_score=0,
                rank=None,
                streak_week_days=[False] * 7,
                streak_ends_at=streak_ends_at_iso(),
                streak_was_reset=False,
            ).model_dump(mode="json")

    async def top_board():
        try:
            return await run_in_threadpool(leaderboard_top_rows, 3, org_id)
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


@router.get("/sessions/{session_id}", response_model=TrainingSessionResponse)
async def get_training_session(
    session_id: str,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Get a specific training session by ID"""
    engine = TrainingEngine(token=token)
    session = await engine.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Training session not found")
    return session


@router.post("/sessions/{session_id}/complete")
async def complete_training_session(
    session_id: str,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """Mark a training session as completed and calculate scores"""
    engine = TrainingEngine(token=token)
    success = await engine.complete_session(session_id)
    if not success:
        raise HTTPException(status_code=404, detail="Training session not found")
    return {"message": "Training session completed successfully"}


@router.websocket("/voice/{session_id}")
async def voice_training_websocket(
    websocket: WebSocket,
    session_id: str,
    token: Optional[str] = Query(
        None, description="JWT token for authentication (deprecated, use auth message)"
    ),
):
    """
    WebSocket endpoint for real-time voice training.

    Flow:
    1. Client connects with session_id
    2. Client sends auth message with JWT token as first message
    3. Backend validates session and connects to OpenAI
    4. Client sends audio chunks as base64
    5. Backend streams audio to OpenAI and returns responses
    6. Client receives audio chunks and transcripts
    """
    await websocket.accept()

    try:
        print(f"[WS] WebSocket connection accepted for session {session_id}")

        # If token not in query params, wait for auth message
        if not token:
            print(f"[WS] Waiting for auth message...")
            try:
                auth_data = await websocket.receive_json()
                if auth_data.get("type") == "auth" and auth_data.get("token"):
                    token = auth_data.get("token")
                    print(f"[WS] Received auth token via message")
                else:
                    print(f"[WS] Invalid auth message received")
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": "Authentication required. Send auth message with token.",
                        }
                    )
                    await websocket.close(code=1008)
                    return
            except Exception as e:
                print(f"[WS] Error receiving auth message: {e}")
                await websocket.send_json({"type": "error", "message": "Authentication failed"})
                await websocket.close(code=1008)
                return

        # Validate token
        if not token:
            await websocket.send_json(
                {"type": "error", "message": "No authentication token provided"}
            )
            await websocket.close(code=1008)
            return

        # Validate session and get persona
        engine = TrainingEngine(token=token)
        print(f"[WS] Getting session...")
        session = await engine.get_session(session_id)
        print(f"[WS] Session found: {session is not None}")

        if not session:
            print(f"[WS] Session not found, closing connection")
            await websocket.send_json({"type": "error", "message": "Session not found"})
            await websocket.close(code=1008)
            return

        # Check if this is a playground session (defer AI greeting until pickup)
        is_playground = (
            session.metadata
            and isinstance(session.metadata, dict)
            and session.metadata.get("mode") == "playground"
        )

        # Start the voice session
        print(f"[WS] Starting voice session... (playground={is_playground})")
        print(
            f"[WS] OpenAI API key configured: {bool(settings.OPENAI_API_KEY and settings.OPENAI_API_KEY != 'your_openai_key_here')}"
        )

        orchestrator = await engine.start_voice_session(
            session_id=session_id,
            openai_api_key=settings.OPENAI_API_KEY,
            defer_greeting=is_playground,
        )
        print(f"[WS] Voice session started: {orchestrator is not None}")

        if not orchestrator:
            print(f"[WS] Failed to start voice session")
            await websocket.send_json({"type": "error", "message": "Failed to start voice session"})
            await websocket.close(code=1011)
            return

        # Send ready signal with persona name
        persona_name = getattr(orchestrator.persona, "name", None) or "AI Prospect"
        print(f"[WS] Sending ready signal... (persona={persona_name})")
        await websocket.send_json(
            {
                "type": "ready",
                "message": "Voice session connected",
                "persona_name": persona_name,
            }
        )
        print(f"[WS] Ready signal sent")

        # Start background task to send AI responses to client
        async def send_ai_responses():
            try:
                print(f"[WS] Starting AI response handler...")
                async for response in orchestrator.get_ai_responses():
                    response_type = response.get("type")
                    if response_type not in ("audio", "transcript"):
                        print(f"[WS] Sending response to client: type={response_type}")

                    if response_type == "audio":
                        # Send audio as base64
                        audio_base64 = base64.b64encode(response["data"]).decode("utf-8")
                        await websocket.send_json(
                            {
                                "type": "audio",
                                "data": audio_base64,
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "transcript":
                        # Send transcript text
                        await websocket.send_json(
                            {
                                "type": "transcript",
                                "role": response.get("role", "assistant"),
                                "data": response["data"],
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "barge_in":
                        # User started talking while AI was speaking; client should stop playback immediately.
                        await websocket.send_json(
                            {
                                "type": "barge_in",
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "prospect_hangup":
                        # Prospect hung up — end session immediately
                        print(f"[WS] Prospect hung up, ending session")
                        summary = await orchestrator.end()
                        summary["ended_by"] = "prospect"
                        await websocket.send_json({"type": "session_ended", "data": summary})
                        return
                    elif response_type == "error":
                        print(f"[WS] Sending error to client: {response['data']}")
                        await websocket.send_json({"type": "error", "message": response["data"]})
                    else:
                        print(f"[WS] Unknown response type: {response_type}")
            except Exception as e:
                print(f"[WS] Error in AI response handler: {e}")
                import traceback

                traceback.print_exc()

        # Start AI response task
        response_task = asyncio.create_task(send_ai_responses())

        # Main loop: receive audio from client
        while True:
            # Check if session was ended by prospect hangup
            if not orchestrator.is_active:
                break

            try:
                data = await websocket.receive_json()

                message_type = data.get("type")

                if message_type == "audio":
                    # Decode base64 audio and send to AI
                    audio_base64 = data.get("data", "")
                    if audio_base64:
                        audio_bytes = base64.b64decode(audio_base64)
                        if not orchestrator.is_active:
                            break
                        await orchestrator.process_user_audio(audio_bytes)
                    else:
                        print(f"[WS] Received empty audio chunk")

                elif message_type == "pickup":
                    # Prospect "picked up" — trigger AI's first greeting
                    print(f"[WS] Pickup received, triggering AI greeting")
                    await orchestrator.trigger_first_response()

                elif message_type == "interrupt":
                    # User wants to interrupt AI
                    await orchestrator.interrupt()

                elif message_type == "end":
                    # End session
                    summary = await orchestrator.end()
                    await websocket.send_json({"type": "session_ended", "data": summary})
                    break

                elif message_type == "ping":
                    # Heartbeat
                    await websocket.send_json({"type": "pong"})

            except WebSocketDisconnect:
                break
            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "message": "Invalid JSON"})
            except Exception as e:
                print(f"Error processing message: {e}")
                try:
                    await websocket.send_json({"type": "error", "message": str(e)})
                except:
                    # Client already disconnected, ignore
                    pass

        # Wait for response task to finish (e.g., sending session_ended after prospect hangup)
        if response_task and not response_task.done():
            try:
                await asyncio.wait_for(response_task, timeout=10.0)
            except (asyncio.TimeoutError, Exception):
                pass

    except Exception as e:
        import traceback

        print(f"WebSocket error: {e}")
        print(f"Error type: {type(e).__name__}")
        print(f"Traceback:")
        traceback.print_exc()
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except:
            pass

    finally:
        # Cleanup
        try:
            if "orchestrator" in locals() and orchestrator:
                await orchestrator.abandon()
        except:
            pass

        try:
            await websocket.close()
        except:
            pass


@router.get("/sessions/{session_id}/transcript")
async def get_session_transcript(session_id: str, user=Depends(get_current_user)):
    """Get the conversation transcript for a training session"""
    logger.info(
        "training.transcript.fetch_start session_id=%s user_id=%s",
        session_id,
        user.id,
    )

    try:
        from uuid import UUID

        from app.database import get_db_session
        from app.models.session_transcripts import SessionTranscript

        session_uuid = UUID(session_id)
        user_uuid = UUID(str(user.id))

        # Get session to verify ownership using TrainingData
        data = TrainingData()
        session = await data.get_session_by_id(session_id)

        if not session:
            raise HTTPException(status_code=404, detail="Session not found")

        if str(session.user_id) != str(user_uuid):
            raise HTTPException(status_code=403, detail="Not authorized")

        # Fetch transcript messages
        with get_db_session() as db:
            transcript_records = (
                db.query(SessionTranscript)
                .filter(SessionTranscript.session_id == session_uuid)
                .order_by(SessionTranscript.timestamp.asc())
                .all()
            )

            # Convert to list of dicts
            messages = []
            for record in transcript_records:
                messages.append(
                    {
                        "id": str(record.id),
                        "speaker": record.speaker,
                        "text": record.message,
                        "timestamp": record.timestamp.isoformat(),
                        "audio_url": record.audio_url,
                        "metadata": record.transcript_metadata or {},
                    }
                )

            # Calculate duration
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
                user.id,
                len(messages),
                duration_seconds,
            )
            return response_data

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
