"""
Gamification DTOs
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class XpTimeseriesPoint(BaseModel):
    date: str  # ISO format date string
    xp: int = 0


class AchievementItem(BaseModel):
    code: str
    title: str
    description: str
    rarity: str
    category: str
    icon: Optional[str] = None
    xp_reward: int = 0

    unlocked: bool = False
    unlocked_at: Optional[datetime] = None

    progress: Optional[int] = None
    max_progress: Optional[int] = None

    criteria: Dict[str, Any] = Field(default_factory=dict)


class GamificationSummary(BaseModel):
    user_id: str

    xp_total: int
    level: int
    xp_in_level: int
    xp_to_next: int

    streak_current: int
    streak_longest: int
    last_login_date: Optional[date] = None

    total_sessions: int = 0
    average_score: int = 0
    best_score: int = 0

    rank: Optional[int] = None

    # Optional: XP awarded in this request (for notifications)
    xp_awarded: Optional[int] = None

    # Streak UX: next UTC midnight, Mon–Sun activity flags, login streak reset signal
    streak_ends_at: Optional[str] = None
    streak_week_days: Optional[List[bool]] = None
    streak_was_reset: bool = False


class LeaderboardEntry(BaseModel):
    user_id: str
    name: str
    total_sessions: int
    average_score: int
    best_score: int
    xp_total: int
    streak_current: int = 0
    rank: int
    previous_rank: Optional[int] = None


class ActivityData(BaseModel):
    date: str
    level: int  # 0-4: 0=no activity, 1=login only, 2=light, 3=medium, 4=heavy
    login: bool
    training_sessions: int
    total_hours: float


class UserActivityResponse(BaseModel):
    activities: List[ActivityData]
    total_active_days: int
    max_streak: int
    current_streak: int
    start_date: str
    end_date: str
