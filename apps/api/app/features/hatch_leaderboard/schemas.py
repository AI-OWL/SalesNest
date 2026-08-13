from typing import Any, Dict, List

from pydantic import BaseModel, Field


class HatchLeaderboardRowResponse(BaseModel):
    user_id: str
    name: str
    rank: int
    modules_completed: int
    quiz_avg_score: float
    hatch_xp: int
    blocks_completed: int
    streak: int
    change: int = 0
    total_modules: int = 0
    days_since_enrollment: int = 1
    # "hatch" = course cohort XP; "practice" = training session / gamification XP
    board_kind: str = "hatch"


class HatchFlashLearningRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000)


class HatchFlashCoachingPoint(BaseModel):
    module: str
    point: str


class HatchFlashLearningResponse(BaseModel):
    headline: str
    coaching_points: List[HatchFlashCoachingPoint] = Field(default_factory=list)
    next_module: str = ""
