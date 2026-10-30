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

    # Enriched in user_summary.enrich_gamification_summary (streak UI / home)
    streak_week_days: Optional[List[bool]] = None
    streak_ends_at: Optional[str] = None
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


class LeaderboardRankInsightRequest(BaseModel):
    """Client sends leaderboard context; server returns LLM narrative."""

    viewer_rank: int = 0
    viewer_xp: int = 0
    viewer_sessions: int = 0
    viewer_avg_score: int = 0
    viewer_best_score: int = 0
    viewer_streak: int = 0
    cohort_label: str = "above_you"
    leading_the_board: bool = False
    axes: List[Dict[str, Any]] = Field(default_factory=list)


class InsightSection(BaseModel):
    title: str = ""
    body: str = ""


class LeaderboardInsightStats(BaseModel):
    """Authoritative Hatch / training stats for leaderboard profile panels."""

    rank: Optional[int] = None
    modules_completed: int = 0
    total_modules: int = 0
    module_completion_pct: int = 0
    quiz_avg_score: float = 0.0
    hatch_xp: int = 0
    blocks_completed: int = 0
    streak: int = 0
    scored_sessions: int = 0


class LeaderboardRankInsightResponse(BaseModel):
    headline: str = ""
    subtitle: str = ""
    graph_annotations: List[str] = Field(default_factory=list)
    deep_dive: List[InsightSection] = Field(default_factory=list)
    next_actions: List[str] = Field(default_factory=list)
    stats: Optional[LeaderboardInsightStats] = None


class LeaderboardPeerInsightRequest(BaseModel):
    target_user_id: str = Field(..., min_length=1)


class LeaderboardPeerInsightResponse(BaseModel):
    target_name: str = ""
    target_rank: Optional[int] = None
    headline: str = ""
    their_edge: List[str] = Field(default_factory=list)
    session_story: str = ""
    your_playbook: List[str] = Field(default_factory=list)
    bridge_the_gap: List[str] = Field(default_factory=list)
    target_stats: Optional[LeaderboardInsightStats] = None
    viewer_stats: Optional[LeaderboardInsightStats] = None


class RepCoachInsightRequest(BaseModel):
    target_user_id: str = Field(..., min_length=1)


class RepCoachInsightResponse(BaseModel):
    """Owner/manager view: coach a sales rep from training telemetry (no peer \"catch up\" framing)."""

    target_name: str = ""
    target_team_rank: Optional[int] = None
    headline: str = ""
    doing_well: List[str] = Field(default_factory=list)
    needs_work: List[str] = Field(default_factory=list)
    objections_focus: List[str] = Field(default_factory=list)
    playbook_coaching: List[str] = Field(default_factory=list)
    analysis: str = ""
    coaching_actions: List[str] = Field(default_factory=list)
    best_performance_window: str = ""
    customer_fit_strengths: List[str] = Field(default_factory=list)
