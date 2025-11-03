"""
Training Session API Routes
"""
from fastapi import APIRouter, HTTPException
from typing import List

from .dto import TrainingSessionCreate, TrainingSessionResponse
from .engine import TrainingEngine

router = APIRouter()
engine = TrainingEngine()


@router.get("/sessions", response_model=List[TrainingSessionResponse])
async def list_training_sessions(user_id: str = None):
    """List training sessions, optionally filtered by user"""
    return await engine.list_sessions(user_id)


@router.post("/sessions", response_model=TrainingSessionResponse)
async def create_training_session(session: TrainingSessionCreate):
    """Start a new training session"""
    return await engine.create_session(session)


@router.get("/sessions/{session_id}", response_model=TrainingSessionResponse)
async def get_training_session(session_id: str):
    """Get a specific training session by ID"""
    session = await engine.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Training session not found")
    return session


@router.post("/sessions/{session_id}/complete")
async def complete_training_session(session_id: str):
    """Mark a training session as completed and calculate scores"""
    success = await engine.complete_session(session_id)
    if not success:
        raise HTTPException(status_code=404, detail="Training session not found")
    return {"message": "Training session completed successfully"}
