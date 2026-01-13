"""
Training Session DTOs (Data Transfer Objects)
"""

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class TrainingSessionCreate(BaseModel):
    """DTO for creating a new training session"""

    user_id: str
    persona_id: str
    lead_id: Optional[str] = None
    session_type: str = "voice"


class TrainingSessionResponse(BaseModel):
    """Complete training session response with all fields"""

    # Core identifiers
    id: str
    session_id: Optional[str] = None  # Alias for id
    user_id: str
    persona_id: str
    lead_id: Optional[str] = None
    
    # Session info
    session_type: str = "voice"
    status: str
    
    # Timestamps
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: Optional[datetime] = None  # ← ADDED
    
    # Duration
    duration_seconds: Optional[int] = None
    duration: Optional[int] = None  # Alias for duration_seconds
    
    # Scoring data
    overall_score: Optional[float] = None  # ← ADDED
    score: Optional[float] = None  # Alias for overall_score
    strengths: Optional[List[str]] = Field(default_factory=list)  # ← ADDED
    improvements: Optional[List[str]] = Field(default_factory=list)  # ← ADDED
    feedback: Optional[str] = None  # ← ADDED
    description: Optional[str] = None  # Alias for feedback
    
    # Related data (loaded separately if needed)
    transcript: Optional[List[dict]] = Field(default_factory=list)
    scores: Optional[dict] = None

    class Config:
        from_attributes = True  # For Pydantic v2
        # orm_mode = True  # For Pydantic v1