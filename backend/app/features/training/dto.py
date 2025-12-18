"""
Training Session Data Transfer Objects (DTOs)
"""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class TrainingSessionCreate(BaseModel):
    """Schema for creating a new training session"""

    user_id: str
    persona_id: str
    session_type: str = Field(..., pattern="^(voice|text)$")
    lead_id: Optional[str] = None  # Optional lead ID for practice sessions


class TrainingSessionResponse(BaseModel):
    """Schema for training session response"""

    id: str
    user_id: str
    persona_id: str
    session_type: str
    transcript: List[Dict] = []
    scores: Optional[Dict] = None
    duration_seconds: Optional[int] = None
    status: str  # in_progress, completed, abandoned
    started_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ScoreBreakdown(BaseModel):
    """Schema for session performance scores"""

    tonality: float = Field(..., ge=0, le=100)
    pacing: float = Field(..., ge=0, le=100)
    objection_handling: float = Field(..., ge=0, le=100)
    talk_listen_ratio: float = Field(..., ge=0, le=100)
    overall: float = Field(..., ge=0, le=100)
