"""
Training Session API Routes
"""

import asyncio
import base64
import json
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
)

from app.config import settings
from app.features.auth.routes import get_current_user, get_token

from .data import TrainingData
from .dto import TrainingSessionCreate, TrainingSessionResponse
from .engine import TrainingEngine

router = APIRouter()


@router.get("/sessions", response_model=List[TrainingSessionResponse])
async def list_training_sessions(
    user_id: Optional[str] = None,
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """List training sessions, optionally filtered by user"""
    engine = TrainingEngine(token=token)
    # If user_id not provided, use current user
    if not user_id:
        user_id = current_user.id
    return await engine.list_sessions(user_id)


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
            print("[WS] Waiting for auth message...")
            try:
                auth_data = await websocket.receive_json()
                if auth_data.get("type") == "auth" and auth_data.get("token"):
                    token = auth_data.get("token")
                    print("[WS] Received auth token via message")
                else:
                    print("[WS] Invalid auth message received")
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
                await websocket.send_json(
                    {"type": "error", "message": "Authentication failed"}
                )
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
        print("[WS] Getting session...")
        session = await engine.get_session(session_id)
        print(f"[WS] Session found: {session is not None}")

        if not session:
            print("[WS] Session not found, closing connection")
            await websocket.send_json({"type": "error", "message": "Session not found"})
            await websocket.close(code=1008)
            return

        # Start the voice session
        print("[WS] Starting voice session...")
        print(
            f"[WS] OpenAI API key configured: {bool(settings.OPENAI_API_KEY and settings.OPENAI_API_KEY != 'your_openai_key_here')}"
        )

        orchestrator = await engine.start_voice_session(
            session_id=session_id, openai_api_key=settings.OPENAI_API_KEY
        )
        print(f"[WS] Voice session started: {orchestrator is not None}")

        if not orchestrator:
            print("[WS] Failed to start voice session")
            await websocket.send_json(
                {"type": "error", "message": "Failed to start voice session"}
            )
            await websocket.close(code=1011)
            return

        # Send ready signal
        print("[WS] Sending ready signal...")
        await websocket.send_json(
            {"type": "ready", "message": "Voice session connected"}
        )
        print("[WS] Ready signal sent")

        # Track last time user spoke (transcript received) for nudge and 30s idle timeout
        last_user_speech_at = [datetime.now(timezone.utc)]
        idle_goodbye_done = asyncio.Event()
        idle_triggered = [False]  # mutable so closure can set
        silence_nudge_sent = [
            False
        ]  # reset when user speaks so we can nudge again after next bot turn

        # Start background task to send AI responses to client
        async def send_ai_responses():
            try:
                print("[WS] Starting AI response handler...")
                async for response in orchestrator.get_ai_responses():
                    response_type = response.get("type")
                    print(f"[WS] Sending response to client: type={response_type}")

                    if response_type == "audio":
                        # Send audio as base64
                        audio_base64 = base64.b64encode(response["data"]).decode(
                            "utf-8"
                        )
                        print(
                            f"[WS] Sending audio chunk to client: {len(response['data'])} bytes"
                        )
                        await websocket.send_json(
                            {
                                "type": "audio",
                                "data": audio_base64,
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "transcript":
                        # Update last user activity when user transcript is received; allow next silence nudge
                        if response.get("role") == "user":
                            last_user_speech_at[0] = datetime.now(timezone.utc)
                            silence_nudge_sent[0] = False
                        # Send transcript text
                        print(
                            f"[WS] Sending transcript to client: role={response.get('role')}"
                        )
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
                    elif response_type == "response_complete":
                        # Reset idle timer when bot finishes speaking (give user 30s to respond)
                        last_user_speech_at[0] = datetime.now(timezone.utc)
                        # If this was the idle goodbye response, signal so idle checker can end session
                        if orchestrator.idle_goodbye_requested:
                            orchestrator.idle_goodbye_requested = False
                            idle_goodbye_done.set()
                        await websocket.send_json(
                            {
                                "type": "response_complete",
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "error":
                        print(f"[WS] Sending error to client: {response['data']}")
                        await websocket.send_json(
                            {"type": "error", "message": response["data"]}
                        )
                    else:
                        print(f"[WS] Unknown response type: {response_type}")
            except Exception as e:
                print(f"[WS] Error in AI response handler: {e}")
                import traceback

                traceback.print_exc()

        # Start AI response task and idle checker (so finally can cancel them)
        response_task = asyncio.create_task(send_ai_responses())
        idle_task = None  # set below

        # After 5s silence (user listening): bot says a short check-in. After 30s: goodbye then end.
        SILENCE_NUDGE_SEC = 8
        IDLE_TIMEOUT_SEC = 30
        IDLE_GOODBYE_WAIT_SEC = 15

        async def idle_checker():
            while True:
                await asyncio.sleep(2)  # Check every 2s so we nudge soon after 5s
                if idle_triggered[0]:
                    return
                if not orchestrator.is_active:
                    return
                elapsed = (
                    datetime.now(timezone.utc) - last_user_speech_at[0]
                ).total_seconds()
                # 5s silence: bot speaks (check-in) so user doesn't have to acknowledge while listening
                if (
                    SILENCE_NUDGE_SEC <= elapsed < IDLE_TIMEOUT_SEC
                    and not silence_nudge_sent[0]
                ):
                    silence_nudge_sent[0] = True
                    print(
                        f"[WS] User silent for {SILENCE_NUDGE_SEC}s — triggering bot check-in"
                    )
                    try:
                        await orchestrator.trigger_silence_nudge()
                    except Exception as e:
                        print(f"[WS] Silence nudge failed: {e}")
                        silence_nudge_sent[0] = False
                elif elapsed >= IDLE_TIMEOUT_SEC:
                    idle_triggered[0] = True
                    print(
                        f"[WS] No user speech for {IDLE_TIMEOUT_SEC}s — triggering goodbye and ending call"
                    )
                    try:
                        await orchestrator.trigger_idle_goodbye()
                        try:
                            await asyncio.wait_for(
                                idle_goodbye_done.wait(), timeout=IDLE_GOODBYE_WAIT_SEC
                            )
                        except asyncio.TimeoutError:
                            print(
                                f"[WS] Idle goodbye response timeout after {IDLE_GOODBYE_WAIT_SEC}s"
                            )
                        summary = await orchestrator.end()
                        await websocket.send_json(
                            {"type": "session_ended", "data": summary}
                        )
                        # Give client time to process session_ended before closing
                        await asyncio.sleep(0.8)
                    except Exception as e:
                        print(f"[WS] Idle goodbye/end failed: {e}")
                        try:
                            await websocket.send_json(
                                {
                                    "type": "error",
                                    "message": "Session ended due to inactivity",
                                }
                            )
                        except Exception:
                            pass
                    try:
                        await websocket.close()
                    except Exception:
                        pass
                    return

        idle_task = asyncio.create_task(idle_checker())

        # Main loop: receive audio from client (runs until disconnect or idle timeout)
        while True:
            try:
                data = await websocket.receive_json()

                message_type = data.get("type")

                if message_type == "audio":
                    # Decode base64 audio and send to AI
                    audio_base64 = data.get("data", "")
                    if audio_base64:
                        audio_bytes = base64.b64decode(audio_base64)
                        print(f"[WS] Received audio chunk: {len(audio_bytes)} bytes")
                        await orchestrator.process_user_audio(audio_bytes)
                    else:
                        print("[WS] Received empty audio chunk")

                elif message_type == "interrupt":
                    # Client stops playback locally; do NOT call orchestrator.interrupt() here.
                    # Backend cancels only when transcript shows a real interruption (not hmm/okay/etc.)
                    # via openai_provider _check_and_handle_interruption(transcript).
                    pass

                elif message_type == "end":
                    # End session
                    summary = await orchestrator.end()
                    await websocket.send_json(
                        {"type": "session_ended", "data": summary}
                    )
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
                except Exception:
                    # Client already disconnected, ignore
                    pass

    except Exception as e:
        import traceback

        print(f"WebSocket error: {e}")
        print(f"Error type: {type(e).__name__}")
        print("Traceback:")
        traceback.print_exc()
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass

    finally:
        # Cleanup: cancel idle checker and response task, then abandon/close
        try:
            if "idle_task" in locals() and idle_task and not idle_task.done():
                idle_task.cancel()
                try:
                    await idle_task
                except asyncio.CancelledError:
                    pass
        except Exception:
            pass
        try:
            if (
                "response_task" in locals()
                and response_task
                and not response_task.done()
            ):
                response_task.cancel()
                try:
                    await response_task
                except asyncio.CancelledError:
                    pass
        except Exception:
            pass
        try:
            if "orchestrator" in locals() and orchestrator and orchestrator.is_active:
                await orchestrator.abandon()
        except Exception:
            pass

        try:
            await websocket.close()
        except Exception:
            pass


@router.get("/sessions/{session_id}/transcript")
async def get_session_transcript(session_id: str, user=Depends(get_current_user)):
    """Get the conversation transcript for a training session"""
    print("🎯 TRANSCRIPT ENDPOINT CALLED!")
    print(f"Session ID: {session_id}")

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
            print(" Session not found")
            raise HTTPException(status_code=404, detail="Session not found")

        if str(session.user_id) != str(user_uuid):
            print(" Not authorized")
            raise HTTPException(status_code=403, detail="Not authorized")

        print(" Session verified, fetching transcripts...")

        # Fetch transcript messages
        with get_db_session() as db:
            transcript_records = (
                db.query(SessionTranscript)
                .filter(SessionTranscript.session_id == session_uuid)
                .order_by(SessionTranscript.timestamp.asc())
                .all()
            )

            print(f" Found {len(transcript_records)} messages")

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
                "created_at": (
                    session.created_at if hasattr(session, "created_at") else None
                ),
            }

            print(f"Returning transcript with {len(messages)} messages")
            return response_data

    except ValueError as e:
        print(f" Invalid UUID: {e}")
        raise HTTPException(status_code=400, detail="Invalid session ID")
    except Exception as e:
        print(f" Error: {e}")
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))
