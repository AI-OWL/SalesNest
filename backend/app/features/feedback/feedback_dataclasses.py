"""Dataclasses for in-memory report construction (spec Phase 1.1)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional


class OverallRating(int, Enum):
    ONE = 1
    TWO = 2
    THREE = 3
    FOUR = 4
    FIVE = 5


class DifficultyFelt(str, Enum):
    TOO_EASY = "too_easy"
    JUST_RIGHT = "just_right"
    TOO_HARD = "too_hard"


class RealisticnessRating(str, Enum):
    NOT_REALISTIC = "not_realistic"
    SOMEWHAT = "somewhat_realistic"
    VERY = "very_realistic"
    INDISTINGUISHABLE = "indistinguishable_from_real"


@dataclass
class UserFeedbackForm:
    session_id: str
    submitted_at: datetime
    overall_rating: Optional[OverallRating] = None
    ai_realisticness: Optional[RealisticnessRating] = None
    difficulty_felt: Optional[DifficultyFelt] = None
    improvement_suggestion: Optional[str] = None
    would_recommend: Optional[bool] = None
    voice_quality_rating: Optional[int] = None
    skills_practiced: list[str] = field(default_factory=list)
    session_mood: Optional[str] = None


@dataclass
class PerformanceMetric:
    label: str
    score: int
    max_score: int = 100
    grade: str = ""
    insight: str = ""
    trend: str = ""


@dataclass
class MomentHighlight:
    timestamp_seconds: int
    label: str
    type: str
    quote: str
    coaching_note: str


@dataclass
class ReportCard:
    session_id: str
    generated_at: datetime
    scenario_title: str
    persona_name: str
    difficulty: str
    duration_seconds: int
    total_turns: int
    overall_score: int
    overall_grade: str
    headline: str
    summary_paragraph: str
    metrics: list[PerformanceMetric]
    highlights: list[MomentHighlight]
    talk_listen_ratio: float
    average_response_time_seconds: float
    filler_word_count: int
    questions_asked: int
    persona_trust_arc: list[float]
    previous_score: Optional[int] = None
    score_delta: Optional[int] = None
    priority_coaching_points: list[str] = field(default_factory=list)
    recommended_next_scenario_id: Optional[str] = None
    recommended_next_scenario_title: Optional[str] = None


def report_card_to_api_dict(card: ReportCard) -> dict[str, Any]:
    """JSON-serializable dict for FastAPI responses."""
    return {
        "session_id": card.session_id,
        "generated_at": card.generated_at.isoformat(),
        "scenario_title": card.scenario_title,
        "persona_name": card.persona_name,
        "difficulty": card.difficulty,
        "duration_seconds": card.duration_seconds,
        "total_turns": card.total_turns,
        "overall_score": card.overall_score,
        "overall_grade": card.overall_grade,
        "headline": card.headline,
        "summary_paragraph": card.summary_paragraph,
        "metrics": [
            {
                "label": m.label,
                "score": m.score,
                "max_score": m.max_score,
                "grade": m.grade,
                "insight": m.insight,
                "trend": m.trend,
            }
            for m in card.metrics
        ],
        "highlights": [
            {
                "timestamp_seconds": h.timestamp_seconds,
                "label": h.label,
                "type": h.type,
                "quote": h.quote,
                "coaching_note": h.coaching_note,
            }
            for h in card.highlights
        ],
        "talk_listen_ratio": card.talk_listen_ratio,
        "average_response_time_seconds": card.average_response_time_seconds,
        "filler_word_count": card.filler_word_count,
        "questions_asked": card.questions_asked,
        "persona_trust_arc": card.persona_trust_arc,
        "previous_score": card.previous_score,
        "score_delta": card.score_delta,
        "priority_coaching_points": card.priority_coaching_points,
        "recommended_next_scenario_id": card.recommended_next_scenario_id,
        "recommended_next_scenario_title": card.recommended_next_scenario_title,
    }


def orm_report_card_to_api_dict(row: Any) -> dict[str, Any]:
    """Map SQLAlchemy SessionReportCard row to the same API shape."""
    metrics = row.metrics_json or []
    highlights = row.highlights_json or []
    trust = row.persona_trust_arc_json or []
    coaching = row.priority_coaching_points_json or []
    return {
        "session_id": str(row.session_id),
        "generated_at": row.generated_at.isoformat() if row.generated_at else "",
        "scenario_title": row.scenario_title or "",
        "persona_name": row.persona_name or "",
        "difficulty": row.difficulty or "medium",
        "duration_seconds": row.duration_seconds or 0,
        "total_turns": row.total_turns or 0,
        "overall_score": row.overall_score,
        "overall_grade": row.overall_grade,
        "headline": row.headline,
        "summary_paragraph": row.summary_paragraph,
        "metrics": metrics,
        "highlights": highlights,
        "talk_listen_ratio": row.talk_listen_ratio,
        "average_response_time_seconds": row.average_response_time_seconds,
        "filler_word_count": row.filler_word_count,
        "questions_asked": row.questions_asked,
        "persona_trust_arc": trust,
        "previous_score": row.previous_score,
        "score_delta": row.score_delta,
        "priority_coaching_points": coaching,
        "recommended_next_scenario_id": row.recommended_next_scenario_id,
        "recommended_next_scenario_title": row.recommended_next_scenario_title,
    }
