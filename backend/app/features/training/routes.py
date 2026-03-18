"""
Training Session API Routes
"""

import asyncio
import base64
import json
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect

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
    token: Optional[str] = Query(None),
):
    """
    DEPRECATED — redirected to the human-parity voice agent.
    The frontend should connect to /api/voice/agent/ws/{session_id} instead.
    This stub accepts the connection and immediately sends a redirect message.
    """
    await websocket.accept()
    await websocket.send_json({
        "type": "error",
        "message": "This endpoint is deprecated. Use /api/voice/agent/ws/" + session_id,
        "redirect": f"/api/voice/agent/ws/{session_id}",
    })
    try:
        await websocket.close(code=1001)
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
