"""
Daily Challenge API
"""
from __future__ import annotations

import json
import logging
import uuid
from datetime import date, datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from typing import List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import Column, Date, Integer, String, Text, Boolean, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID as PGUUID, JSONB
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, get_db_session
from app.features.auth.routes import get_current_user
from app.models import Profile, TrainingSession, UserGamification

logger = logging.getLogger(__name__)
router = APIRouter()

# ─── In-memory store (replace with DB in production) ─────────────────────────
_challenges: dict[str, dict] = {}  # date_str → challenge
_attempts: dict[str, list[dict]] = {}  # date_str → list of attempts

# ─── Curated scenario pool ────────────────────────────────────────────────────
CURATED_CHALLENGES = [
    {
        "title": "The Skeptical CFO",
        "scenario_brief": "Close a $50k annual contract with Sarah Chen, CFO of MidMarket Corp. She's budget-constrained after a failed SaaS implementation last year, actively evaluating your competitor, and needs ROI proof within 6 months. You have 5 minutes to build trust and secure a commitment.",
        "difficulty": 3,
        "xp_reward": 200,
        "bonus_xp_top3": 500,
    },
    {
        "title": "The Distracted VP",
        "scenario_brief": "Michael Torres, VP of Sales at a growing startup, keeps getting interrupted by Slack notifications and says he only has 3 minutes. He hasn't read your proposal. Get his buy-in to schedule a full demo with his team this week.",
        "difficulty": 3,
        "xp_reward": 200,
        "bonus_xp_top3": 500,
    },
    {
        "title": "The Competitor Loyalist",
        "scenario_brief": "Amanda Hayes has been using your competitor for 4 years and is happy with them. She agreed to this call only as a favour to her colleague. You have 5 minutes to plant a seed of doubt and earn a second meeting.",
        "difficulty": 4,
        "xp_reward": 250,
        "bonus_xp_top3": 600,
    },
    {
        "title": "The Price Negotiator",
        "scenario_brief": "Robert Kim is ready to buy but wants a 40% discount. His competitor offer is probably inflated. You can offer max 15%. Find a creative way to close the gap without destroying your margin or precedent.",
        "difficulty": 3,
        "xp_reward": 200,
        "bonus_xp_top3": 500,
    },
    {
        "title": "The Technical Gatekeeper",
        "scenario_brief": "David Park, Head of Engineering, was brought in to 'technically evaluate' your solution. He's skeptical of sales pitches and speaks only in data. You need to get his technical sign-off to move the deal forward.",
        "difficulty": 4,
        "xp_reward": 250,
        "bonus_xp_top3": 600,
    },
]


def _get_user_effective_day_key(current_user: Union[dict, object]) -> str:
    """
    Daily rotation key based on the user's local time.

    Challenge changes at 9:00 AM in the user's timezone:
    - If local time is before 09:00, we use "yesterday" as the effective day.
    """
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(getattr(current_user, "id", ""))
    tz_str: Optional[str] = None

    # Fetch timezone from profile onboarding_data.user_settings.timezone
    try:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if profile and profile.onboarding_data:
                user_settings = (profile.onboarding_data or {}).get("user_settings", {}) or {}
                tz_str = user_settings.get("timezone")
    except Exception:
        tz_str = None

    try:
        tz = ZoneInfo(tz_str) if tz_str else ZoneInfo("UTC")
    except Exception:
        tz = ZoneInfo("UTC")

    now_local = datetime.now(timezone.utc).astimezone(tz)
    effective_date = (now_local.date() - timedelta(days=1)) if now_local.hour < 9 else now_local.date()
    return effective_date.isoformat()


def _get_or_create_challenge(day_key: str) -> dict:
    if day_key not in _challenges:
        idx = hash(day_key) % len(CURATED_CHALLENGES)
        template = CURATED_CHALLENGES[idx]
        _challenges[day_key] = {
            "id": str(uuid.uuid4()),
            "challenge_date": day_key,
            **template,
            "attempts_count": 0,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

    # Update attempts count
    _challenges[day_key]["attempts_count"] = len(_attempts.get(day_key, []))
    return _challenges[day_key]


# ─── DTOs ─────────────────────────────────────────────────────────────────────

class DailyChallengeResponse(BaseModel):
    id: str
    challenge_date: str
    title: str
    scenario_brief: str
    difficulty: int
    xp_reward: int
    bonus_xp_top3: int
    attempts_count: int
    user_attempt: Optional[dict] = None


class LeaderboardEntry(BaseModel):
    rank: int
    user_id: str
    display_name: str
    score: int
    xp_earned: int
    submitted_at: str


class SubmitAttemptRequest(BaseModel):
    call_id: str
    score: int
    ocean_score: Optional[int] = None
    duration_sec: Optional[int] = None


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.get("/daily-challenge/today", response_model=DailyChallengeResponse)
async def get_today_challenge(current_user=Depends(get_current_user)):
    """Return today's challenge with user's attempt if any."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)
    day_key = _get_user_effective_day_key(current_user)
    challenge = _get_or_create_challenge(day_key)

    user_attempt = next(
        (a for a in _attempts.get(day_key, []) if a["user_id"] == user_id),
        None
    )

    return DailyChallengeResponse(**challenge, user_attempt=user_attempt)


@router.post("/daily-challenge/submit")
async def submit_attempt(body: SubmitAttemptRequest, current_user=Depends(get_current_user)):
    """Submit a daily challenge attempt."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)
    day_key = _get_user_effective_day_key(current_user)
    challenge = _get_or_create_challenge(day_key)

    # Check for duplicate attempt
    today_attempts = _attempts.get(day_key, [])
    existing = next((a for a in today_attempts if a["user_id"] == user_id), None)
    if existing:
        raise HTTPException(status_code=409, detail="You've already submitted today's challenge")

    attempt = {
        "id": str(uuid.uuid4()),
        "challenge_id": challenge["id"],
        "user_id": user_id,
        "call_id": body.call_id,
        "score": body.score,
        "ocean_score": body.ocean_score,
        "duration_sec": body.duration_sec,
        "xp_earned": challenge["xp_reward"],
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }

    if day_key not in _attempts:
        _attempts[day_key] = []
    _attempts[day_key].append(attempt)

    # Sort and assign ranks
    _attempts[day_key].sort(key=lambda a: -a["score"])
    for i, a in enumerate(_attempts[day_key]):
        a["rank"] = i + 1
        if i < 3:
            a["xp_earned"] = challenge["xp_reward"] + challenge["bonus_xp_top3"]

    rank = next((a["rank"] for a in _attempts[day_key] if a["user_id"] == user_id), 0)

    # Award XP
    try:
        with get_db_session() as db:
            gam = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            if gam:
                gam.xp_total = (gam.xp_total or 0) + attempt["xp_earned"]
                db.commit()
    except Exception as e:
        logger.warning(f"XP award failed: {e}")

    return {
        "status": "submitted",
        "rank": rank,
        "total_attempts": len(_attempts[day_key]),
        "xp_earned": attempt["xp_earned"],
    }


@router.get("/daily-challenge/leaderboard", response_model=List[LeaderboardEntry])
async def get_challenge_leaderboard(current_user=Depends(get_current_user)):
    """Return today's leaderboard."""
    day_key = _get_user_effective_day_key(current_user)
    attempts = sorted(_attempts.get(day_key, []), key=lambda a: -a["score"])

    # Need user profiles - using stub names for now
    entries = []
    for i, a in enumerate(attempts[:20]):
        uid = a["user_id"]
        entries.append(LeaderboardEntry(
            rank=i + 1,
            user_id=uid,
            display_name=uid[:8] + "...",
            score=a["score"],
            xp_earned=a["xp_earned"],
            submitted_at=a["submitted_at"],
        ))
    return entries
