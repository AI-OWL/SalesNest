"""
Gamification API Routes
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, func

from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import TrainingSession, XpEvent

from .data import GamificationData
from .dto import (
    AchievementItem,
    ActivityData,
    GamificationSummary,
    LeaderboardEntry,
    UserActivityResponse,
    XpTimeseriesPoint,
)
from .engine import GamificationEngine

logger = logging.getLogger(__name__)


router = APIRouter()


def _streak_ends_at_iso() -> str:
    """Next UTC midnight (streak rolls if no login before then)."""
    tomorrow = datetime.now(timezone.utc).date() + timedelta(days=1)
    return datetime.combine(tomorrow, datetime.min.time(), tzinfo=timezone.utc).isoformat()


def _enrich_summary(
    base: GamificationSummary,
    user_id: str,
    *,
    streak_was_reset: Optional[bool] = None,
    login_result: Optional[Dict] = None,
) -> GamificationSummary:
    data = GamificationData()
    week = data.week_activity_flags_mon_sun(user_id)
    swr = streak_was_reset
    if login_result is not None and "streak_was_reset" in login_result:
        swr = bool(login_result.get("streak_was_reset"))
    return base.model_copy(
        update={
            "streak_week_days": week,
            "streak_ends_at": _streak_ends_at_iso(),
            "streak_was_reset": bool(swr) if swr is not None else False,
        }
    )


@router.get("/login")
async def login_info():
    """
    Info endpoint - explains that /login requires POST method.
    This is helpful when accessing the URL directly in a browser.
    """
    return {
        "message": "This endpoint requires POST method",
        "endpoint": "/api/gamification/login",
        "method": "POST",
        "description": "Register a login (awards daily login XP + updates streak). Idempotent per day.",
        "headers": {
            "Authorization": "Bearer <your_jwt_token>",
            "Content-Type": "application/json",
        },
    }


@router.post("/login", response_model=GamificationSummary)
async def register_login(current_user=Depends(get_current_user)):
    """
    Register a login (awards daily login XP + updates streak).
    Idempotent per day.

    NOTE: This endpoint is now OPTIONAL. Gamification is automatically
    initialized when users sign in via /api/auth/signin. This endpoint
    is kept for backward compatibility and manual refresh scenarios.
    """
    try:
        engine = GamificationEngine()
        login_result = engine.register_login(str(current_user.id))
        summary = await get_my_gamification(current_user=current_user)
        # Include XP awarded info for frontend notifications
        summary.xp_awarded = login_result.get("xp_awarded", 0)
        return _enrich_summary(
            summary,
            str(current_user.id),
            login_result=login_result,
        )
    except Exception as e:
        import traceback

        logger.error(
            f"Error in register_login for user {current_user.id}: {str(e)}\n{traceback.format_exc()}"
        )
        raise


@router.get("/me", response_model=GamificationSummary)
async def get_my_gamification(current_user=Depends(get_current_user)):
    engine = GamificationEngine()
    # Recompute level and get fresh stats within a session
    with get_db_session() as db:
        stats = engine._recompute_and_persist_level(str(current_user.id), db=db)
        # Access all attributes while still in session to avoid DetachedInstanceError
        xp_total = int(stats.xp_total or 0)
        level = int(stats.level or 1)
        xp_in_level = int(stats.xp_in_level or 0)
        xp_to_next = int(stats.xp_to_next or 100)
        streak_current = int(stats.streak_current or 0)
        streak_longest = int(stats.streak_longest or 0)
        last_login_date = stats.last_login_date

    data = GamificationData()
    training_stats = data.get_training_stats(str(current_user.id))
    rank = data.get_user_rank_by_xp(str(current_user.id))
    base = GamificationSummary(
        user_id=str(current_user.id),
        xp_total=xp_total,
        level=level,
        xp_in_level=xp_in_level,
        xp_to_next=xp_to_next,
        streak_current=streak_current,
        streak_longest=streak_longest,
        last_login_date=last_login_date,
        total_sessions=training_stats["total_sessions"],
        average_score=training_stats["average_score"],
        best_score=training_stats["best_score"],
        rank=rank,
    )
    return _enrich_summary(base, str(current_user.id))


@router.get("/xp/timeseries", response_model=List[XpTimeseriesPoint])
async def get_xp_timeseries(
    days: int = Query(30, ge=7, le=365),
    current_user=Depends(get_current_user),
):
    data = GamificationData()
    points = data.xp_timeseries(str(current_user.id), days=days)
    # Convert day (date) to ISO string format
    return [XpTimeseriesPoint(date=p["day"].isoformat(), xp=p["xp"]) for p in points]


@router.get("/achievements", response_model=List[AchievementItem])
async def list_achievements(current_user=Depends(get_current_user)):
    """Get user achievements with progress"""
    try:
        # Refresh progress/unlocks based on latest user state
        engine = GamificationEngine()
        engine.evaluate_achievements(str(current_user.id))

        data = GamificationData()
        data.ensure_default_achievements()
        rows = data.get_achievements_for_user(str(current_user.id))
        out: List[AchievementItem] = []
        for item in rows:
            ach = item["achievement"]  # Now a dict, not SQLAlchemy object
            u = item["user"]  # Now a dict or None, not SQLAlchemy object
            out.append(
                AchievementItem(
                    code=ach["code"],
                    title=ach["title"],
                    description=ach["description"],
                    rarity=ach["rarity"],
                    category=ach["category"],
                    icon=ach.get("icon"),
                    xp_reward=ach["xp_reward"],
                    unlocked=bool(u and u.get("unlocked_at")),
                    unlocked_at=u.get("unlocked_at") if u else None,
                    progress=u.get("progress", 0) if u else 0,
                    max_progress=u.get("max_progress", 0) if u else 0,
                    criteria=ach.get("criteria", {}),
                )
            )
        return out
    except Exception as e:
        import traceback

        logger.error(
            f"Error in list_achievements for user {current_user.id}: {str(e)}\n{traceback.format_exc()}"
        )
        raise


@router.get("/leaderboard", response_model=List[LeaderboardEntry])
async def get_leaderboard(
    limit: int = Query(200, ge=1, le=500),
    previous_days: int = Query(7, ge=1, le=30),
    current_user=Depends(get_current_user),
):
    """
    Get leaderboard with all users ranked by XP.
    Returns all users from the database, even if they have no gamification data.
    Ensures the current user is always included even if not in top results.
    """
    data = GamificationData()
    current_user_id = str(current_user.id)

    # Get a larger limit to ensure we include all users
    rows = data.list_leaderboard(limit=limit)
    prev_ranks = data.compute_previous_ranks(days=previous_days, limit=limit)

    # Check if current user is in the results
    current_user_in_results = any(r["user_id"] == current_user_id for r in rows)

    # If current user is not in results, fetch their data separately
    if not current_user_in_results:
        current_user_data = data.get_training_stats(current_user_id)
        current_user_gamification = data.get_or_create_user_gamification(current_user_id)
        current_user_name = data.get_profile_name(current_user_id)

        rows.append(
            {
                "user_id": current_user_id,
                "name": current_user_name,
                "xp_total": int(current_user_gamification["xp_total"] or 0),
                "streak_current": int(current_user_gamification["streak_current"] or 0),
                "total_sessions": current_user_data["total_sessions"],
                "average_score": current_user_data["average_score"],
                "best_score": current_user_data["best_score"],
            }
        )

        # Re-sort with current user included
        rows.sort(key=lambda x: (x["xp_total"], -x["total_sessions"]), reverse=True)

    out: List[LeaderboardEntry] = []
    for idx, r in enumerate(rows, start=1):
        out.append(
            LeaderboardEntry(
                user_id=r["user_id"],
                name=r["name"],
                total_sessions=r["total_sessions"],
                average_score=r["average_score"],
                best_score=r["best_score"],
                xp_total=r["xp_total"],
                streak_current=r["streak_current"],
                rank=idx,
                previous_rank=prev_ranks.get(r["user_id"]),
            )
        )
    return out


@router.get("/user/{user_id}", response_model=GamificationSummary)
async def get_user_profile(
    user_id: str,
    current_user=Depends(get_current_user),
):
    """
    Get another user's gamification profile.
    Returns their XP, level, streak, achievements, and training stats.
    """
    engine = GamificationEngine()
    data = GamificationData()

    # Recompute level and get fresh stats
    with get_db_session() as db:
        stats = engine._recompute_and_persist_level(user_id, db=db)
        xp_total = int(stats.xp_total or 0)
        level = int(stats.level or 1)
        xp_in_level = int(stats.xp_in_level or 0)
        xp_to_next = int(stats.xp_to_next or 100)
        streak_current = int(stats.streak_current or 0)
        streak_longest = int(stats.streak_longest or 0)
        last_login_date = stats.last_login_date

    training_stats = data.get_training_stats(user_id)
    rank = data.get_user_rank_by_xp(user_id)

    base = GamificationSummary(
        user_id=user_id,
        xp_total=xp_total,
        level=level,
        xp_in_level=xp_in_level,
        xp_to_next=xp_to_next,
        streak_current=streak_current,
        streak_longest=streak_longest,
        last_login_date=last_login_date,
        total_sessions=training_stats["total_sessions"],
        average_score=training_stats["average_score"],
        best_score=training_stats["best_score"],
        rank=rank,
    )
    return _enrich_summary(base, user_id)


@router.get("/user/{user_id}/achievements", response_model=List[AchievementItem])
async def get_user_achievements(
    user_id: str,
    current_user=Depends(get_current_user),
):
    """Get another user's achievements"""
    try:
        engine = GamificationEngine()
        engine.evaluate_achievements(user_id)

        data = GamificationData()
        data.ensure_default_achievements()
        rows = data.get_achievements_for_user(user_id)
        out: List[AchievementItem] = []
        for item in rows:
            ach = item["achievement"]  # Now a dict, not SQLAlchemy object
            u = item["user"]  # Now a dict or None, not SQLAlchemy object
            out.append(
                AchievementItem(
                    code=ach["code"],
                    title=ach["title"],
                    description=ach["description"],
                    rarity=ach["rarity"],
                    category=ach["category"],
                    icon=ach.get("icon"),
                    xp_reward=ach["xp_reward"],
                    unlocked=bool(u and u.get("unlocked_at")),
                    unlocked_at=u.get("unlocked_at") if u else None,
                    progress=u.get("progress", 0) if u else 0,
                    max_progress=u.get("max_progress", 0) if u else 0,
                    criteria=ach.get("criteria", {}),
                )
            )
        return out
    except Exception as e:
        import traceback

        logger.error(
            f"Error in get_user_achievements for user {user_id}: {str(e)}\n{traceback.format_exc()}"
        )
        raise


@router.get("/activity", response_model=UserActivityResponse)
async def get_user_activity(
    days: int = Query(365, ge=30, le=365),
    current_user=Depends(get_current_user),
):
    """
    Get user activity data for heatmap (daily login + training sessions with duration).
    Returns activity per day for the last N days with color levels based on time spent.
    """
    end_date = date.today()
    start_date = end_date - timedelta(days=days)

    with get_db_session() as db:
        user_id = str(current_user.id)

        # Get daily login activity (from xp_events with event_type='login')
        login_events = (
            db.query(
                func.date(XpEvent.created_at).label("activity_date"),
                func.count(XpEvent.id).label("login_count"),
            )
            .filter(
                and_(
                    XpEvent.user_id == user_id,
                    XpEvent.event_type == "login",
                    func.date(XpEvent.created_at) >= start_date,
                    func.date(XpEvent.created_at) <= end_date,
                )
            )
            .group_by(func.date(XpEvent.created_at))
            .all()
        )

        # Get daily training activity (from training_sessions with duration)
        training_sessions = (
            db.query(
                func.date(TrainingSession.completed_at).label("activity_date"),
                func.count(TrainingSession.id).label("session_count"),
                func.sum(TrainingSession.duration_seconds).label("total_duration"),
            )
            .filter(
                and_(
                    TrainingSession.user_id == user_id,
                    TrainingSession.status == "completed",
                    TrainingSession.completed_at.isnot(None),
                    func.date(TrainingSession.completed_at) >= start_date,
                    func.date(TrainingSession.completed_at) <= end_date,
                )
            )
            .group_by(func.date(TrainingSession.completed_at))
            .all()
        )

        # Build activity map
        activity_map = {}

        # Process login events
        for event in login_events:
            activity_date = event.activity_date.isoformat()
            if activity_date not in activity_map:
                activity_map[activity_date] = {
                    "login": True,
                    "training_sessions": 0,
                    "total_duration_seconds": 0,
                    "total_hours": 0.0,
                }
            else:
                activity_map[activity_date]["login"] = True

        # Process training sessions
        for session in training_sessions:
            activity_date = session.activity_date.isoformat()
            duration_seconds = int(session.total_duration or 0)
            duration_hours = duration_seconds / 3600.0

            if activity_date not in activity_map:
                activity_map[activity_date] = {
                    "login": False,
                    "training_sessions": 0,
                    "total_duration_seconds": 0,
                    "total_hours": 0.0,
                }

            activity_map[activity_date]["training_sessions"] = int(session.session_count or 0)
            activity_map[activity_date]["total_duration_seconds"] = duration_seconds
            activity_map[activity_date]["total_hours"] = round(duration_hours, 2)

        # Build full date range with activity levels
        activity_list = []
        current_date = start_date
        while current_date <= end_date:
            date_str = current_date.isoformat()
            activity = activity_map.get(
                date_str,
                {
                    "login": False,
                    "training_sessions": 0,
                    "total_duration_seconds": 0,
                    "total_hours": 0.0,
                },
            )

            # Activity level (0–4): darker = more time on platform (GitHub-style)
            minutes = activity["total_duration_seconds"] / 60.0
            if activity["login"] or activity["training_sessions"] > 0:
                if minutes >= 120:
                    level = 4
                elif minutes >= 45:
                    level = 3
                elif minutes >= 15:
                    level = 2
                else:
                    level = 1
            else:
                level = 0

            activity_list.append(
                {
                    "date": date_str,
                    "level": level,
                    "login": activity["login"],
                    "training_sessions": activity["training_sessions"],
                    "total_hours": activity["total_hours"],
                }
            )

            current_date += timedelta(days=1)

        # Calculate stats
        total_active_days = len([a for a in activity_list if a["level"] > 0])
        max_streak = 0
        current_streak = 0
        for activity in activity_list:
            if activity["level"] > 0:
                current_streak += 1
                max_streak = max(max_streak, current_streak)
            else:
                current_streak = 0

        return UserActivityResponse(
            activities=[ActivityData(**a) for a in activity_list],
            total_active_days=total_active_days,
            max_streak=max_streak,
            current_streak=current_streak,
            start_date=start_date.isoformat(),
            end_date=end_date.isoformat(),
        )
