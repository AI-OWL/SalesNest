"""
Skill Heatmap Data Transfer Objects (DTOs)
"""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class ContributorBreakdown(BaseModel):
    """Contributor breakdown for a skill score"""

    training: float = Field(..., description="Training component (0-100)")
    ai: float = Field(..., description="AI analysis component (0-100)")
    feedback: float = Field(..., description="Manager feedback component (0-100)")


class TeamHeatmapCell(BaseModel):
    """Single cell in team heatmap"""

    rep_id: str
    rep_name: str
    skill_id: str
    skill_name: str
    score: float = Field(..., ge=0, le=100, description="Skill score 0-100")
    delta: Optional[float] = Field(None, description="Change vs previous period")
    sample_size: int = Field(..., ge=0, description="Number of sessions contributing")


class TeamHeatmapResponse(BaseModel):
    """Team heatmap response"""

    cells: List[TeamHeatmapCell]
    skills: List[Dict[str, str]]  # [{id, name}]
    reps: List[Dict[str, str]]  # [{id, name}]


class RepHeatmapCell(BaseModel):
    """Single cell in rep heatmap"""

    skill_id: str
    skill_name: str
    score: float = Field(..., ge=0, le=100)
    delta: Optional[float] = None
    trend_slope: Optional[float] = None
    contributors: ContributorBreakdown


class RepHeatmapResponse(BaseModel):
    """Rep heatmap response"""

    rep_id: str
    rep_name: str
    cells: List[RepHeatmapCell]
    period_start: datetime
    period_end: datetime


class TimeseriesPoint(BaseModel):
    """Single point in timeseries"""

    date: datetime
    score: float


class DistributionStats(BaseModel):
    """Distribution statistics"""

    p10: float
    p50: float
    p90: float
    mean: float
    std: float


class TopSession(BaseModel):
    """Top contributing session"""

    session_id: str
    date: datetime
    module_name: Optional[str] = None
    training_norm: float
    ai_norm: float
    feedback_norm: Optional[float] = None


class CellDetailResponse(BaseModel):
    """Cell detail drill-down response"""

    rep_id: str
    rep_name: str
    skill_id: str
    skill_name: str
    current_score: float
    delta: Optional[float] = None
    trend_slope: Optional[float] = None
    sample_size: int
    timeseries: List[TimeseriesPoint]
    distribution: DistributionStats
    contributors: ContributorBreakdown
    top_sessions: List[TopSession]


class RecomputeRequest(BaseModel):
    """Request to recompute scores"""

    start_date: datetime
    end_date: datetime
    team_id: Optional[str] = None
    rep_id: Optional[str] = None
