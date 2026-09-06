"""
Training Session DTOs (Data Transfer Objects)
"""

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class TrainingSessionCreate(BaseModel):
    """DTO for creating a new training session"""

    user_id: str
    persona_id: Optional[str] = None  # ← FIXED: Made optional to handle persona generation failures
    lead_id: Optional[str] = None
    session_type: str = "voice"
    metadata: Optional[dict] = None  # e.g. {"flow": "ai_practice"} vs CRM lead training


class TrainingSessionResponse(BaseModel):
    """Complete training session response with all fields"""

    # Core identifiers
    id: str
    session_id: Optional[str] = None  # Alias for id
    user_id: str
    persona_id: Optional[str] = None  # ← ALSO FIXED: Made optional for consistency
    lead_id: Optional[str] = None
    # Denormalized from joined Lead (list/detail APIs) so clients are not limited by /leads/batch max 50 IDs
    lead_display_name: Optional[str] = None
    lead_company_name: Optional[str] = None
    lead_source: Optional[str] = None
    persona_name: Optional[str] = None  # From joined Persona for list/dashboard labels

    # Session info
    session_type: str = "voice"
    status: str

    # Timestamps
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: Optional[datetime] = None

    # Duration
    duration_seconds: Optional[int] = None
    duration: Optional[int] = None  # Alias for duration_seconds

    # Scoring data
    overall_score: Optional[float] = None
    score: Optional[float] = None  # Alias for overall_score
    analysis_status: Optional[str] = None
    strengths: Optional[List[str]] = Field(default_factory=list)
    improvements: Optional[List[str]] = Field(default_factory=list)
    feedback: Optional[str] = None
    description: Optional[str] = None  # Alias for feedback

    # Session metadata (playground mode, scenario info, etc.)
    metadata: Optional[dict] = None

    # Related data (loaded separately if needed)
    transcript: Optional[List[dict]] = Field(default_factory=list)
    scores: Optional[dict] = None

    class Config:
        from_attributes = True  # For Pydantic v2
        # orm_mode = True  # For Pydantic v1
