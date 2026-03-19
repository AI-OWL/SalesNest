"""
Skill Radar API — 8-axis personal skill profile
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text

from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import SessionScore, TrainingSession

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── DTOs ────────────────────────────────────────────────────────────────────

class SkillSnapshot(BaseModel):
    empathy: float = 0
    confidence: float = 0
    objection_handling: float = 0
    clarity: float = 0
    pacing: float = 0
    active_listening: float = 0
    closing: float = 0
    rapport: float = 0
    computed_at: Optional[datetime] = None
    calls_analyzed: int = 0


class SkillHistory(BaseModel):
    computed_at: datetime
    empathy: float
    confidence: float
    objection_handling: float
    clarity: float
    pacing: float
    active_listening: float
    closing: float
    rapport: float


class SkillRadarResponse(BaseModel):
    current: SkillSnapshot
    previous: Optional[SkillSnapshot] = None
    history: List[SkillHistory] = []
    tips: List[dict] = []


# ─── Skill computation from session scores ───────────────────────────────────

SKILL_TIPS = {
    "empathy": {
        "label": "Empathy",
        "tip": "Use phrases like 'I completely understand' and 'That's a fair concern' more often.",
    },
    "confidence": {
        "label": "Confidence",
        "tip": "Slow down, lower your pitch slightly, and commit to your statements without hedging.",
    },
    "objection_handling": {
        "label": "Objection Handling",
        "tip": "Acknowledge, clarify, then reframe — never argue directly with an objection.",
    },
    "clarity": {
        "label": "Clarity",
        "tip": "Reduce filler words (um, uh, like). Pause instead of filling silence.",
    },
    "pacing": {
        "label": "Pacing",
        "tip": "Aim for 120–155 WPM. Record yourself and listen back.",
    },
    "active_listening": {
        "label": "Active Listening",
        "tip": "Pause for 1s after the prospect finishes before responding.",
    },
    "closing": {
        "label": "Closing",
        "tip": "In the last 20% of the call, ask a direct close question rather than summarising.",
    },
    "rapport": {
        "label": "Rapport",
        "tip": "In the first 60 seconds, find one personal connection before going into the pitch.",
    },
}


def _scores_to_skills(scores_rows: list) -> SkillSnapshot:
    """
    Map SessionScore rows → 8 skill axes using available score fields.
    Falls back gracefully if the session score model has different fields.
    """
    if not scores_rows:
        return SkillSnapshot()

    def avg(field: str) -> float:
        vals = []
        for row in scores_rows:
            v = None
            if hasattr(row, field):
                v = getattr(row, field)
            elif isinstance(row, dict):
                v = row.get(field)
            if v is not None:
                try:
                    vals.append(float(v))
                except (TypeError, ValueError):
                    pass
        return round(sum(vals) / len(vals), 1) if vals else 0.0

    # Map available scoring fields to 8 skill axes
    empathy = avg("empathy_score") or avg("warmth") or avg("overall_score") * 0.9
    confidence = avg("confidence_score") or avg("confidence") or avg("overall_score") * 0.95
    obj_handling = avg("objection_handling_score") or avg("objection_score") or avg("overall_score") * 0.85
    clarity = avg("clarity_score") or avg("communication_score") or avg("overall_score") * 0.9
    pacing = avg("pacing_score") or avg("energy") or avg("overall_score") * 0.85
    listening = avg("active_listening_score") or avg("listening_score") or avg("overall_score") * 0.8
    closing = avg("closing_score") or avg("close_score") or avg("overall_score") * 0.85
    rapport = avg("rapport_score") or avg("warmth") or avg("overall_score") * 0.9

    return SkillSnapshot(
        empathy=min(100, empathy),
        confidence=min(100, confidence),
        objection_handling=min(100, obj_handling),
        clarity=min(100, clarity),
        pacing=min(100, pacing),
        active_listening=min(100, listening),
        closing=min(100, closing),
        rapport=min(100, rapport),
        calls_analyzed=len(scores_rows),
        computed_at=datetime.now(timezone.utc),
    )


def _build_tips(current: SkillSnapshot, previous: Optional[SkillSnapshot]) -> list:
    skills = [
        ("empathy", current.empathy),
        ("confidence", current.confidence),
        ("objection_handling", current.objection_handling),
        ("clarity", current.clarity),
        ("pacing", current.pacing),
        ("active_listening", current.active_listening),
        ("closing", current.closing),
        ("rapport", current.rapport),
    ]
    # Sort by weakest first
    weakest = sorted(skills, key=lambda x: x[1])[:3]
    tips = []
    for skill_key, score in weakest:
        info = SKILL_TIPS.get(skill_key, {})
        delta = None
        if previous:
            prev_val = getattr(previous, skill_key, 0)
            delta = round(score - prev_val, 1)
        tips.append({
            "skill": skill_key,
            "label": info.get("label", skill_key),
            "score": round(score, 1),
            "tip": info.get("tip", ""),
            "delta": delta,
        })
    return tips


# ─── Routes ──────────────────────────────────────────────────────────────────

@router.get("/skill-radar", response_model=SkillRadarResponse)
async def get_skill_radar(current_user=Depends(get_current_user)):
    """Return 8-axis skill profile for the authenticated user."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)

    with get_db_session() as db:
        # Fetch last 20 scored sessions for this user
        recent_scores = (
            db.query(SessionScore)
            .join(TrainingSession, SessionScore.session_id == TrainingSession.id)
            .filter(TrainingSession.user_id == user_id)
            .order_by(SessionScore.created_at.desc())
            .limit(20)
            .all()
        )

        if not recent_scores:
            return SkillRadarResponse(
                current=SkillSnapshot(),
                tips=list(SKILL_TIPS[k] | {"skill": k, "score": 0, "delta": None} for k in list(SKILL_TIPS)[:3]),
            )

        # Current = last 10 calls, previous = calls 11-20 for comparison
        current_batch = recent_scores[:10]
        prev_batch = recent_scores[10:] if len(recent_scores) > 10 else None

        current_skills = _scores_to_skills(current_batch)
        prev_skills = _scores_to_skills(prev_batch) if prev_batch else None

        # Build history (each call becomes one point)
        history = []
        for score in reversed(recent_scores[:20]):
            snap = _scores_to_skills([score])
            history.append(SkillHistory(
                computed_at=score.created_at or datetime.now(timezone.utc),
                empathy=snap.empathy,
                confidence=snap.confidence,
                objection_handling=snap.objection_handling,
                clarity=snap.clarity,
                pacing=snap.pacing,
                active_listening=snap.active_listening,
                closing=snap.closing,
                rapport=snap.rapport,
            ))

        tips = _build_tips(current_skills, prev_skills)

        return SkillRadarResponse(
            current=current_skills,
            previous=prev_skills,
            history=history,
            tips=tips,
        )


@router.get("/skill-radar/history", response_model=List[SkillHistory])
async def get_skill_history(limit: int = 20, current_user=Depends(get_current_user)):
    """Return per-call skill history for trend charts."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)

    with get_db_session() as db:
        scores = (
            db.query(SessionScore)
            .join(TrainingSession, SessionScore.session_id == TrainingSession.id)
            .filter(TrainingSession.user_id == user_id)
            .order_by(SessionScore.created_at.asc())
            .limit(limit)
            .all()
        )

        return [
            SkillHistory(
                computed_at=s.created_at or datetime.now(timezone.utc),
                **{k: _scores_to_skills([s]).__dict__[k] for k in [
                    "empathy", "confidence", "objection_handling",
                    "clarity", "pacing", "active_listening", "closing", "rapport"
                ]}
            )
            for s in scores
        ]
