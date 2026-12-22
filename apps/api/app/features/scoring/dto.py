"""
Scoring Data Transfer Objects (DTOs)
"""

from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class ScoreBreakdown(BaseModel):
    """Individual score metrics"""

    tonality: int = Field(..., ge=0, le=100, description="Tonality & confidence score")
    pacing: int = Field(..., ge=0, le=100, description="Pacing & energy score")
    objection_handling: Optional[int] = Field(
        None,
        ge=0,
        le=100,
        description="Objection handling score (null when no objections occurred on the call)",
    )
    talk_listen_ratio: int = Field(..., ge=0, le=100, description="Talk/listen balance score")
    overall: int = Field(..., ge=0, le=100, description="Overall weighted score")


class ObjectionDetail(BaseModel):
    """Details about a single objection"""

    objection: str = Field(..., description="The objection raised by the buyer")
    overcome: bool = Field(..., description="Whether the objection was overcome")
    rep_response: str = Field(..., description="How the rep responded")
    better_response: Optional[str] = Field(
        None, description="A better way to respond (if not overcome well)"
    )


class ObjectionAnalysis(BaseModel):
    """Summary of all objections in a session"""

    total_raised: int = Field(0, description="Total number of objections raised")
    total_overcome: int = Field(0, description="Number of objections overcome")
    details: List[ObjectionDetail] = Field(
        default_factory=list, description="Details for each objection"
    )


class GetScoresResponse(BaseModel):
    """
    Response for GET /sessions/{id}/scores.
    Returns 200 with status 'pending' when scores are not ready yet (no 404).
    Incomplete / evaluation_unavailable never include fabricated scores.
    """

    status: Literal["ready", "pending", "incomplete", "evaluation_unavailable"] = Field(
        ...,
        description=(
            "ready = scores available; pending = still processing; "
            "incomplete = not enough evidence for an overall score; "
            "evaluation_unavailable = transcript/eval could not be trusted"
        ),
    )
    scores: Optional["SessionScoreResponse"] = Field(
        None, description="Present when status is ready"
    )
    message: Optional[str] = Field(
        None, description="Rep-facing explanation when overall score is suppressed"
    )
    evaluation_status: Optional[str] = Field(
        None, description="Mirrors training session metadata.evaluation_status when set"
    )


class SessionScoreResponse(BaseModel):
    """Complete session score with feedback"""

    session_id: str
    scores: ScoreBreakdown
    objections: ObjectionAnalysis = Field(
        default_factory=ObjectionAnalysis, description="Objection analysis"
    )
    strengths: List[str] = Field(default_factory=list, description="Key strengths identified")
    improvements: List[str] = Field(default_factory=list, description="Areas for improvement")
    next_steps: List[str] = Field(default_factory=list, description="Actionable next steps")
    metrics: dict = Field(default_factory=dict, description="Basic conversation metrics")
    # Optional gamification fields (for real-time UI updates)
    xp_awarded: Optional[int] = None
    xp_total: Optional[int] = None
    level: Optional[int] = None
    xp_in_level: Optional[int] = None
    xp_to_next: Optional[int] = None
    achievements_unlocked: Optional[List[str]] = None

    class Config:
        from_attributes = True


class TranscriptEntry(BaseModel):
    """A single transcript entry"""

    speaker: str = Field(..., description="'user' or 'ai'")
    message: str = Field(..., description="The message content")
    timestamp: Optional[str] = Field(None, description="Timestamp of the message")


class PracticeGradeResponse(BaseModel):
    """Practice grade for display in lead's practice tab"""

    session_id: str
    persona_name: str
    scores: ScoreBreakdown
    completed_at: str
    duration_seconds: int

    class Config:
        from_attributes = True


class PracticeSessionDetailResponse(BaseModel):
    """Full details of a practice session including transcript and feedback"""

    session_id: str
    lead_id: Optional[str] = None
    lead_name: Optional[str] = None
    persona_id: str
    persona_name: str
    scores: ScoreBreakdown
    objections: ObjectionAnalysis = Field(default_factory=ObjectionAnalysis)
    strengths: List[str] = Field(default_factory=list)
    improvements: List[str] = Field(default_factory=list)
    next_steps: List[str] = Field(default_factory=list)
    transcript: List[TranscriptEntry] = Field(default_factory=list)
    duration_seconds: int = 0
    completed_at: Optional[str] = None
    metrics: dict = Field(default_factory=dict)

    class Config:
        from_attributes = True


# Resolve forward reference for GetScoresResponse.scores
GetScoresResponse.model_rebuild()
