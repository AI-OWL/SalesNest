"""Pydantic response models for the Team Calls admin endpoint."""

from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel


class TeamCallRep(BaseModel):
    id: str
    name: str


class TeamCallItem(BaseModel):
    id: str
    title: str
    call_type: str  # "practice" | "uploaded"
    score: Optional[int] = None
    score_band: str  # "strong" | "on_track" | "needs_work" | "unscored"
    duration_seconds: Optional[int] = None
    occurred_at: Optional[str] = None
    rep: TeamCallRep
    has_transcript: bool = False
    transcript_href: str
    analysis_href: str


class TeamCallsDistribution(BaseModel):
    strong: int = 0
    on_track: int = 0
    needs_work: int = 0
    unscored: int = 0


class TeamCallsTrendPoint(BaseModel):
    date: str
    average_score: Optional[float] = None


class TeamCallHighlight(BaseModel):
    id: str
    title: str
    score: int
    rep_name: str


class TeamCallsSummary(BaseModel):
    average_score: Optional[float] = None
    total_calls: int = 0
    distribution: TeamCallsDistribution = TeamCallsDistribution()
    trend: List[TeamCallsTrendPoint] = []
    best: Optional[TeamCallHighlight] = None
    latest: Optional[TeamCallHighlight] = None


class TeamCallsResponse(BaseModel):
    summary: TeamCallsSummary
    items: List[TeamCallItem]
    total: int
    reps: List[TeamCallRep]
