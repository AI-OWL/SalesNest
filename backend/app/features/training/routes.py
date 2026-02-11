"""
Training Session API Routes
"""

import base64
import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.config import settings
from app.features.auth.routes import get_current_user, get_token
from app.models.session_transcripts import SessionTranscript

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


@router.post("/warm-voice")
async def warm_voice(
    current_user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    """
    Pre-open a PersonaPlex connection in the background so the next voice session starts with no delay.
    Call after login or when the user lands on the training UI.
    """
    engine = TrainingEngine(token=token)
    await engine.warm_voice_background()
    return {"status": "ok"}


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
                try:
                    await websocket.send_json({"type": "error", "message": "Authentication failed"})
                    await websocket.close(code=1008)
                except Exception:
                    pass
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

        # Start the voice session
        print(f"[WS] Starting voice session...")
        print(
            f"[WS] OpenAI API key configured: {bool(settings.OPENAI_API_KEY and settings.OPENAI_API_KEY != 'your_openai_key_here')}"
        )

        orchestrator = await engine.start_voice_session(
            session_id=session_id, openai_api_key=settings.OPENAI_API_KEY
        )
        print(f"[WS] Voice session started: {orchestrator is not None}")

        if not orchestrator:
            print(f"[WS] Failed to start voice session")
            await websocket.send_json({"type": "error", "message": "Failed to start voice session"})
            await websocket.close(code=1011)
            return

        # Send ready signal
        print(f"[WS] Sending ready signal...")
        await websocket.send_json({"type": "ready", "message": "Voice session connected"})
        print(f"[WS] Ready signal sent")

        # Start background task to send AI responses to client
        async def send_ai_responses():
            try:
                print(f"[WS] Starting AI response handler...")
                async for response in orchestrator.get_ai_responses():
                    response_type = response.get("type")
                    print(f"[WS] Sending response to client: type={response_type}")

                    if response_type == "audio":
                        # Send audio as base64
                        audio_base64 = base64.b64encode(response["data"]).decode("utf-8")
                        print(f"[WS] Sending audio chunk to client: {len(response['data'])} bytes")
                        await websocket.send_json(
                            {
                                "type": "audio",
                                "data": audio_base64,
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "transcript":
                        # Send transcript text
                        print(f"[WS] Sending transcript to client: role={response.get('role')}")
                        await websocket.send_json(
                            {
                                "type": "transcript",
                                "role": response.get("role", "assistant"),
                                "data": response["data"],
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "barge_in":
                        await websocket.send_json(
                            {
                                "type": "barge_in",
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "clear_buffer":
                        # HybridVoiceProvider: clear playback queue immediately (barge-in / interrupt).
                        await websocket.send_json(
                            {
                                "type": "clear_buffer",
                                "metadata": response.get("metadata", {}),
                            }
                        )
                    elif response_type == "error":
                        print(f"[WS] Sending error to client: {response['data']}")
                        await websocket.send_json({"type": "error", "message": response["data"]})
                    elif response_type == "response_complete":
                        # OpenAI Realtime: end of one response; no payload to send (optional ack)
                        pass
                    else:
                        print(f"[WS] Unknown response type: {response_type}")
            except Exception as e:
                print(f"[WS] Error in AI response handler: {e}")
                import traceback

                traceback.print_exc()

        # Start AI response task
        import asyncio

        response_task = asyncio.create_task(send_ai_responses())

        # Main loop: receive audio from client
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
                        print(f"[WS] Received empty audio chunk")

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
            print(f" Session not found")
            raise HTTPException(status_code=404, detail="Session not found")

        if str(session.user_id) != str(user_uuid):
            print(f" Not authorized")
            raise HTTPException(status_code=403, detail="Not authorized")

        print(f" Session verified, fetching transcripts...")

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
                "created_at": (session.created_at if hasattr(session, "created_at") else None),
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
