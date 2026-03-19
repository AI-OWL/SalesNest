"""
Emotion Heatmap API Routes
- GET /api/calls/{call_id}/emotions        → full emotion timeline for replay
- GET /api/calls/{call_id}/ocean-score     → OCEAN compatibility post-call
- POST /api/calls/{call_id}/emotions/analyze → trigger post-call analysis
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import Column, BigInteger, Float, String, ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID as PGUUID, JSONB
from sqlalchemy.orm import Session

from app.database import Base, get_db_session
from app.features.auth.routes import get_current_user
from app.models import SessionScore, TrainingSession

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── In-memory store for live sessions (cleared on call end) ─────────────────
# For persistent storage: store to DB in background task
_live_emotion_frames: dict[str, list[dict]] = {}
_live_ocean_scores: dict[str, dict] = {}


# ─── DTOs ─────────────────────────────────────────────────────────────────────

class EmotionFrame(BaseModel):
    timestamp_ms: int
    confidence: float
    hesitation: float
    energy: float
    warmth: float
    stress: float


class EmotionTimelineResponse(BaseModel):
    call_id: str
    frames: List[EmotionFrame]
    total_frames: int


class OceanScoreResponse(BaseModel):
    score: int
    grade: str
    feedback: List[str]
    strongest_dimension: str
    weakest_dimension: str
    dimension_scores: dict


# ─── In-session frame storage (called from WebSocket loop) ───────────────────

def store_emotion_frame(session_id: str, frame: dict) -> None:
    """Called from voice pipeline background task to accumulate frames."""
    if session_id not in _live_emotion_frames:
        _live_emotion_frames[session_id] = []
    _live_emotion_frames[session_id].append(frame)
    # Cap at 1000 frames to prevent unbounded growth (~8 min at 500ms intervals)
    if len(_live_emotion_frames[session_id]) > 1000:
        _live_emotion_frames[session_id] = _live_emotion_frames[session_id][-1000:]


def get_session_frames(session_id: str) -> list[dict]:
    return _live_emotion_frames.get(session_id, [])


def clear_session_frames(session_id: str) -> None:
    _live_emotion_frames.pop(session_id, None)
    _live_ocean_scores.pop(session_id, None)


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.get("/calls/{call_id}/emotions", response_model=EmotionTimelineResponse)
async def get_emotion_timeline(call_id: str, current_user=Depends(get_current_user)):
    """Return full emotion timeline for a completed or live call."""
    frames = _live_emotion_frames.get(call_id, [])
    return EmotionTimelineResponse(
        call_id=call_id,
        frames=[EmotionFrame(**f) for f in frames if isinstance(f, dict) and "timestamp_ms" in f],
        total_frames=len(frames),
    )


@router.get("/calls/{call_id}/ocean-score", response_model=OceanScoreResponse)
async def get_ocean_score(call_id: str, current_user=Depends(get_current_user)):
    """Return OCEAN compatibility score for a completed call."""
    cached = _live_ocean_scores.get(call_id)
    if cached:
        return OceanScoreResponse(**cached)

    # Attempt to compute from stored frames
    frames = _live_emotion_frames.get(call_id, [])
    if not frames:
        raise HTTPException(status_code=404, detail="No emotion data for this call")

    try:
        from voice.emotion.analyzer import compute_ocean_match
        user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)

        # Try to get persona OCEAN from DB
        persona_ocean = {"O": 50, "C": 60, "E": 65, "A": 60, "N": 40}
        with get_db_session() as db:
            session = db.query(TrainingSession).filter(
                TrainingSession.id == call_id,
                TrainingSession.user_id == user_id,
            ).first()
            if session and session.persona_id:
                from app.models import Persona
                persona = db.query(Persona).filter(Persona.id == session.persona_id).first()
                if persona and hasattr(persona, 'personality_traits'):
                    traits = persona.personality_traits or {}
                    if isinstance(traits, dict):
                        persona_ocean = {
                            "O": traits.get("openness", 50),
                            "C": traits.get("conscientiousness", 60),
                            "E": traits.get("extraversion", 65),
                            "A": traits.get("agreeableness", 60),
                            "N": traits.get("neuroticism", 40),
                        }

        result = compute_ocean_match(frames, persona_ocean)
        _live_ocean_scores[call_id] = result
        return OceanScoreResponse(**result)
    except ImportError:
        raise HTTPException(status_code=503, detail="Emotion analyzer not available")


@router.post("/calls/{call_id}/emotions/analyze")
async def trigger_emotion_analysis(
    call_id: str,
    background_tasks: BackgroundTasks,
    current_user=Depends(get_current_user),
):
    """Trigger post-call OCEAN analysis (async background task)."""
    frames = _live_emotion_frames.get(call_id, [])
    if not frames:
        return {"status": "no_data", "message": "No emotion frames found for this call"}

    def _run_analysis():
        try:
            from voice.emotion.analyzer import compute_ocean_match
            persona_ocean = {"O": 50, "C": 60, "E": 65, "A": 60, "N": 40}
            result = compute_ocean_match(frames, persona_ocean)
            _live_ocean_scores[call_id] = result
            logger.info(f"OCEAN analysis complete for {call_id}: score={result['score']}")
        except Exception as e:
            logger.error(f"OCEAN analysis failed for {call_id}: {e}")

    background_tasks.add_task(_run_analysis)
    return {"status": "queued", "frames_count": len(frames)}
