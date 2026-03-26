"""
Gamification API Routes
"""

from __future__ import annotations

import logging
from typing import List

from fastapi import APIRouter, Depends, Query
from starlette.concurrency import run_in_threadpool

from app.core.ttl_cache import TTLCache
from app.features.auth.routes import get_current_user

from .db_tasks import (
    sync_build_leaderboard,
    sync_get_user_achievements,
    sync_get_user_profile_summary,
    sync_list_achievements,
    sync_register_login,
    sync_user_activity,
    sync_xp_timeseries,
)
from .dto import (
    AchievementItem,
    GamificationSummary,
    LeaderboardEntry,
    UserActivityResponse,
    XpTimeseriesPoint,
)
from .user_summary import build_gamification_summary, enrich_gamification_summary

logger = logging.getLogger(__name__)

router = APIRouter()

# Short TTL: leaderboard is expensive; XP updates propagate within one refresh window.
_leaderboard_cache: TTLCache = TTLCache(ttl_seconds=45.0)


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
        login_result = await run_in_threadpool(sync_register_login, str(current_user.id))
        summary = await get_my_gamification(current_user=current_user)
        # Include XP awarded info for frontend notifications
        summary.xp_awarded = login_result.get("xp_awarded", 0)
        return enrich_gamification_summary(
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
    return await run_in_threadpool(build_gamification_summary, str(current_user.id))


@router.get("/xp/timeseries", response_model=List[XpTimeseriesPoint])
async def get_xp_timeseries(
    days: int = Query(30, ge=7, le=365),
    current_user=Depends(get_current_user),
):
    return await run_in_threadpool(sync_xp_timeseries, str(current_user.id), days)


@router.get("/achievements", response_model=List[AchievementItem])
async def list_achievements(current_user=Depends(get_current_user)):
    """Get user achievements with progress"""
    try:
        return await run_in_threadpool(sync_list_achievements, str(current_user.id))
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
    current_user_id = str(current_user.id)
    cache_key = (limit, previous_days, current_user_id)
    cached = _leaderboard_cache.get(cache_key)
    if cached is not None:
        return cached
    out = await run_in_threadpool(sync_build_leaderboard, limit, previous_days, current_user_id)
    _leaderboard_cache.set(cache_key, out)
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
    return await run_in_threadpool(sync_get_user_profile_summary, user_id)


@router.get("/user/{user_id}/achievements", response_model=List[AchievementItem])
async def get_user_achievements(
    user_id: str,
    current_user=Depends(get_current_user),
):
    """Get another user's achievements"""
    try:
        return await run_in_threadpool(sync_get_user_achievements, user_id)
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
    return await run_in_threadpool(sync_user_activity, str(current_user.id), days)
