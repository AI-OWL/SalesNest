"""
Scoring Data Transfer Objects (DTOs)
"""
from pydantic import BaseModel, Field
from typing import List, Optional


class ScoreBreakdown(BaseModel):
    """Individual score metrics"""
    tonality: int = Field(..., ge=0, le=100, description="Tonality & confidence score")
    pacing: int = Field(..., ge=0, le=100, description="Pacing & energy score")
    objection_handling: int = Field(..., ge=0, le=100, description="Objection handling score")
    talk_listen_ratio: int = Field(..., ge=0, le=100, description="Talk/listen balance score")
    overall: int = Field(..., ge=0, le=100, description="Overall weighted score")


class SessionScoreResponse(BaseModel):
    """Complete session score with feedback"""
    session_id: str
    scores: ScoreBreakdown
    strengths: List[str] = Field(default_factory=list, description="Key strengths identified")
    improvements: List[str] = Field(default_factory=list, description="Areas for improvement")
    next_steps: List[str] = Field(default_factory=list, description="Actionable next steps")
    metrics: dict = Field(default_factory=dict, description="Basic conversation metrics")

    class Config:
        from_attributes = True
