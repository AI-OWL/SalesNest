"""Contracts for /api/overview. A missing measurement is always null, never 0."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

Window = Literal["7d", "14d", "30d", "90d"]
SkillKey = Literal["payment", "trade_in", "product", "appointment", "discovery"]


class SparkPointOut(BaseModel):
    at: datetime
    score: int


class RepOverviewKpisOut(BaseModel):
    window_days: int
    practice_score: Optional[int] = None
    practice_sessions: int = 0
    delta_vs_prior: Optional[int] = None
    sparkline_points: list[SparkPointOut] = []  # oldest first
    weekly_completed: int = 0
    weekly_goal: Optional[int] = None
    weakest_skill: Optional[str] = None
    weakest_skill_key: Optional[SkillKey] = None
    weakest_skill_score: Optional[int] = None
    focus_tip: Optional[str] = None
    focus_tip_pending: bool = False
    training_completed: int = 0
    training_total: int = 0
    active_course_name: Optional[str] = None
    last_updated_at: Optional[datetime] = None  # newest underlying activity


class WeeklyGoalUpdate(BaseModel):
    weekly_goal: int = Field(ge=1, le=100)


class WeeklyGoalOut(BaseModel):
    weekly_goal: int


class FocusTipShape(BaseModel):
    """What OpenAI must return."""

    focus_tip: str = Field(description="One actionable coaching instruction, 12 words or fewer.")
