"""Dataclasses for in-memory report construction (spec Phase 1.1)."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any, Optional
from uuid import UUID as UUIDType


def _coerce_jsonb_list(raw: Any) -> list:
    """Normalize JSONB / legacy shapes to a list (never raises)."""
    if raw is None:
        return []
    if isinstance(raw, list):
        return raw
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return parsed
            if isinstance(parsed, dict):
                return [parsed]
        except (json.JSONDecodeError, TypeError):
            return []
        return []
    if isinstance(raw, dict):
        return [raw]
    return []


def _coerce_jsonb_str_list(raw: Any) -> list[str]:
    out: list[str] = []
    for x in _coerce_jsonb_list(raw):
        if isinstance(x, str):
            out.append(x)
        elif x is not None:
            out.append(str(x))
    return out


def _coerce_metrics_list(raw: Any) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for x in _coerce_jsonb_list(raw):
        if isinstance(x, dict):
            out.append(x)
    return out


def _coerce_float_list(raw: Any) -> list[float]:
    out: list[float] = []
    for x in _coerce_jsonb_list(raw):
        try:
            out.append(float(x))
        except (TypeError, ValueError):
            pass
    return out


def _safe_iso_utc(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime):
        return val.isoformat()
    if isinstance(val, date):
        return val.isoformat()
    return str(val)


def _safe_int(val: Any, default: int = 0) -> int:
    if val is None:
        return default
    try:
        return int(val)
    except (TypeError, ValueError):
        return default


def _safe_float_opt(val: Any) -> float | None:
    if val is None:
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def _sanitize_json_value(val: Any) -> Any:
    """Make nested JSONB structures safe for FastAPI JSONResponse."""
    if val is None or isinstance(val, (str, int, float, bool)):
        return val
    if isinstance(val, Decimal):
        return float(val)
    if isinstance(val, UUIDType):
        return str(val)
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    if isinstance(val, dict):
        return {str(k): _sanitize_json_value(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [_sanitize_json_value(x) for x in val]
    return str(val)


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
class TranscriptCorrection:
    """AI coaching tied to something the user actually said."""

    user_said: str
    what_was_wrong: str
    better_approach: str


@dataclass
class SkillRadarPoint:
    """One axis on the performance radar (0–100)."""

    key: str
    label: str
    score: int
    insight: str = ""


@dataclass
class VocalSpeechDimension:
    """Delivery insight inferred from transcript text (STT), not raw audio."""

    category_key: str
    label: str
    score: int
    insight: str


@dataclass
class GrowthInsights:
    """Bundled growth / radar / delivery coaching for the report card API."""

    skill_radar: list[SkillRadarPoint] = field(default_factory=list)
    vocal_speech: list[VocalSpeechDimension] = field(default_factory=list)
    focus_areas: list[str] = field(default_factory=list)
    growth_narrative: str = ""


def _empty_growth_insights() -> GrowthInsights:
    return GrowthInsights()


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
    transcript_corrections: list[TranscriptCorrection] = field(default_factory=list)
    previous_score: Optional[int] = None
    score_delta: Optional[int] = None
    priority_coaching_points: list[str] = field(default_factory=list)
    recommended_next_scenario_id: Optional[str] = None
    recommended_next_scenario_title: Optional[str] = None
    growth_insights: GrowthInsights = field(default_factory=_empty_growth_insights)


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
        "transcript_corrections": [
            {
                "user_said": c.user_said,
                "what_was_wrong": c.what_was_wrong,
                "better_approach": c.better_approach,
            }
            for c in card.transcript_corrections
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
        "growth_insights": {
            "skill_radar": [
                {
                    "key": p.key,
                    "label": p.label,
                    "score": p.score,
                    "insight": p.insight,
                }
                for p in card.growth_insights.skill_radar
            ],
            "vocal_speech": [
                {
                    "category_key": v.category_key,
                    "label": v.label,
                    "score": v.score,
                    "insight": v.insight,
                }
                for v in card.growth_insights.vocal_speech
            ],
            "focus_areas": list(card.growth_insights.focus_areas),
            "growth_narrative": card.growth_insights.growth_narrative,
        },
    }


def _growth_insights_from_jsonb(raw: Any) -> dict[str, Any]:
    """Normalize DB JSONB to API growth_insights shape."""
    empty: dict[str, Any] = {
        "skill_radar": [],
        "vocal_speech": [],
        "focus_areas": [],
        "growth_narrative": "",
    }
    if raw is None:
        return empty
    if not isinstance(raw, dict):
        return empty
    radar_out: list[dict[str, Any]] = []
    for x in _coerce_metrics_list(raw.get("skill_radar")):
        if not isinstance(x, dict):
            continue
        try:
            sc = int(x.get("score", 0))
        except (TypeError, ValueError):
            sc = 0
        sc = max(0, min(100, sc))
        radar_out.append(
            {
                "key": str(x.get("key", ""))[:64],
                "label": str(x.get("label", ""))[:120],
                "score": sc,
                "insight": str(x.get("insight", ""))[:500],
            }
        )
    vocal_out: list[dict[str, Any]] = []
    for x in _coerce_metrics_list(raw.get("vocal_speech")):
        if not isinstance(x, dict):
            continue
        try:
            sc = int(x.get("score", 0))
        except (TypeError, ValueError):
            sc = 0
        sc = max(0, min(100, sc))
        vocal_out.append(
            {
                "category_key": str(x.get("category_key", ""))[:64],
                "label": str(x.get("label", ""))[:120],
                "score": sc,
                "insight": str(x.get("insight", ""))[:800],
            }
        )
    fa: list[str] = []
    for s in _coerce_jsonb_list(raw.get("focus_areas")):
        if isinstance(s, str) and s.strip():
            fa.append(s.strip()[:500])
    narrative = raw.get("growth_narrative")
    narrative_str = str(narrative).strip()[:4000] if narrative is not None else ""
    return {
        "skill_radar": radar_out,
        "vocal_speech": vocal_out,
        "focus_areas": fa[:12],
        "growth_narrative": narrative_str,
    }


def orm_report_card_to_api_dict(row: Any) -> dict[str, Any]:
    """Map SQLAlchemy SessionReportCard row to the same API shape."""
    metrics = [
        _sanitize_json_value(m) for m in _coerce_metrics_list(getattr(row, "metrics_json", None))
    ]
    highlights = [
        _sanitize_json_value(h) for h in _coerce_metrics_list(getattr(row, "highlights_json", None))
    ]
    corrections_raw = getattr(row, "transcript_corrections_json", None)
    transcript_corrections = [
        _sanitize_json_value(x)
        for x in _coerce_metrics_list(corrections_raw)
        if isinstance(x, dict)
    ]
    trust = _coerce_float_list(getattr(row, "persona_trust_arc_json", None))
    coaching = _coerce_jsonb_str_list(getattr(row, "priority_coaching_points_json", None))

    rec_id = getattr(row, "recommended_next_scenario_id", None)
    rec_id_str = str(rec_id) if rec_id is not None else None
    rec_title = getattr(row, "recommended_next_scenario_title", None)
    rec_title_str = str(rec_title)[:512] if rec_title is not None else None

    return {
        "session_id": str(getattr(row, "session_id", "")),
        "generated_at": _safe_iso_utc(getattr(row, "generated_at", None)),
        "scenario_title": (getattr(row, "scenario_title", None) or "") or "",
        "persona_name": (getattr(row, "persona_name", None) or "") or "",
        "difficulty": (getattr(row, "difficulty", None) or "medium") or "medium",
        "duration_seconds": _safe_int(getattr(row, "duration_seconds", None), 0),
        "total_turns": _safe_int(getattr(row, "total_turns", None), 0),
        "overall_score": _safe_int(getattr(row, "overall_score", None), 0),
        "overall_grade": (getattr(row, "overall_grade", None) or "") or "",
        "headline": (getattr(row, "headline", None) or "") or "",
        "summary_paragraph": (getattr(row, "summary_paragraph", None) or "") or "",
        "metrics": metrics,
        "highlights": highlights,
        "transcript_corrections": transcript_corrections,
        "talk_listen_ratio": _safe_float_opt(getattr(row, "talk_listen_ratio", None)),
        "average_response_time_seconds": _safe_float_opt(
            getattr(row, "average_response_time_seconds", None)
        ),
        "filler_word_count": _safe_int(getattr(row, "filler_word_count", None), 0),
        "questions_asked": _safe_int(getattr(row, "questions_asked", None), 0),
        "persona_trust_arc": trust,
        "previous_score": (
            _safe_int(getattr(row, "previous_score", None), 0)
            if getattr(row, "previous_score", None) is not None
            else None
        ),
        "score_delta": (
            _safe_int(getattr(row, "score_delta", None), 0)
            if getattr(row, "score_delta", None) is not None
            else None
        ),
        "priority_coaching_points": coaching,
        "recommended_next_scenario_id": rec_id_str,
        "recommended_next_scenario_title": rec_title_str,
        "growth_insights": _growth_insights_from_jsonb(getattr(row, "growth_insights_json", None)),
    }
