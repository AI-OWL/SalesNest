"""
Gamification API Routes
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, func
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.features.auth.context import AuthContext, get_auth_context
from app.features.auth.routes import get_current_user
from app.models import Profile, TrainingSession, XpEvent

from .data import GamificationData
from .dto import (
    AchievementItem,
    ActivityData,
    GamificationSummary,
    InsightSection,
    LeaderboardEntry,
    LeaderboardPeerInsightRequest,
    LeaderboardPeerInsightResponse,
    LeaderboardRankInsightRequest,
    LeaderboardRankInsightResponse,
    RepCoachInsightRequest,
    RepCoachInsightResponse,
    UserActivityResponse,
    XpTimeseriesPoint,
)
from .engine import GamificationEngine
from .leaderboard_ai import (
    generate_coach_rep_insight_llm,
    generate_peer_insight_llm,
    generate_rank_insight_llm,
)
from .user_summary import build_gamification_summary, rank_for_org_context, summary_for_auth

logger = logging.getLogger(__name__)


router = APIRouter()


def _summary_for_auth(auth: AuthContext) -> GamificationSummary:
    """Build gamification summary for the authenticated user (sync)."""
    return summary_for_auth(auth)


@router.get("/login")
def login_info():
    """
    Info endpoint - explains that /login requires POST method.
    This is helpful when accessing the URL directly in a browser.
    """
    return {
        "message": "This endpoint requires POST method",
        "endpoint": "/api/gamification/login",
        "method": "POST",
        "description": "Register a login (awards daily login XP). Practice streak updates from voice training only. Idempotent per day.",
        "headers": {
            "Authorization": "Bearer <your_jwt_token>",
            "Content-Type": "application/json",
        },
    }


@router.post("/login", response_model=GamificationSummary)
def register_login(auth: AuthContext = Depends(get_auth_context)):
    """
    Register a login (awards daily login XP; practice streak is from scored training only).
    Idempotent per day.

    NOTE: This endpoint is now OPTIONAL. Gamification is automatically
    initialized when users sign in via /api/auth/signin. This endpoint
    is kept for backward compatibility and manual refresh scenarios.
    """
    try:
        engine = GamificationEngine()
        login_result = engine.register_login(str(auth.user_id))
        summary = _summary_for_auth(auth).model_copy(
            update={"xp_awarded": login_result.get("xp_awarded", 0)}
        )
        return summary
    except Exception as e:
        import traceback

        logger.error(
            f"Error in register_login for user {auth.user_id}: {str(e)}\n{traceback.format_exc()}"
        )
        raise


@router.get("/me", response_model=GamificationSummary)
def get_my_gamification(auth: AuthContext = Depends(get_auth_context)):
    """Single source of truth with streak week + ends_at (matches training dashboard)."""
    return _summary_for_auth(auth)


@router.get("/xp/timeseries", response_model=List[XpTimeseriesPoint])
def get_xp_timeseries(
    days: int = Query(30, ge=7, le=365),
    current_user=Depends(get_current_user),
):
    data = GamificationData()
    points = data.xp_timeseries(str(current_user.id), days=days)
    # Convert day (date) to ISO string format
    return [XpTimeseriesPoint(date=p["day"].isoformat(), xp=p["xp"]) for p in points]


@router.get("/achievements", response_model=List[AchievementItem])
def list_achievements(current_user=Depends(get_current_user)):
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
def get_leaderboard(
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
                "xp_total": int(current_user_gamification.xp_total or 0),
                "streak_current": int(current_user_gamification.streak_current or 0),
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


@router.get("/leaderboard/team", response_model=List[LeaderboardEntry])
def get_team_leaderboard(
    limit: int = Query(200, ge=1, le=500),
    previous_days: int = Query(7, ge=1, le=30),
    range: str = Query("all", pattern="^(week|month|year|all)$"),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Team-scoped standings for invited/accepted sales reps in the viewer's organization.
    Admins and sales reps may access; roster is always filtered to auth.org_id.
    ``range`` limits XP and session stats to the current calendar week, month, or year.
    """
    if not auth.org_id:
        return []

    data = GamificationData()
    oid = str(auth.org_id)
    rows = data.list_team_leaderboard(oid, limit=limit, since=data.period_start(range))
    team_ids = [r["user_id"] for r in rows]
    prev_ranks = data.compute_previous_ranks_for_users(team_ids, days=previous_days)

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
def get_user_profile(
    user_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Get another user's gamification profile within the viewer's org team roster.
    """
    from uuid import UUID

    try:
        target_uuid = UUID(str(user_id).strip())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid user id") from exc

    with get_db_session() as db:
        from app.features.team.org_rep_roster import assert_can_view_team_member

        assert_can_view_team_member(
            db,
            viewer_id=auth.user_id,
            target_id=target_uuid,
            org_id=auth.org_id,
        )

    engine = GamificationEngine()
    data = GamificationData()

    # Recompute level and get fresh stats
    with get_db_session() as db:
        engine.sync_voice_practice_streak(user_id, db=db)
        stats = engine._recompute_and_persist_level(user_id, db=db)
        xp_total = int(stats.xp_total or 0)
        level = int(stats.level or 1)
        xp_in_level = int(stats.xp_in_level or 0)
        xp_to_next = int(stats.xp_to_next or 100)
        streak_current = int(stats.streak_current or 0)
        streak_longest = int(stats.streak_longest or 0)
        last_login_date = stats.last_login_date

    training_stats = data.get_training_stats(user_id)
    rank = rank_for_org_context(user_id, str(auth.org_id) if auth.org_id else None)

    return GamificationSummary(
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


@router.get("/user/{user_id}/achievements", response_model=List[AchievementItem])
def get_user_achievements(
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
def get_user_activity(
    days: int = Query(365, ge=30, le=400),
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

            # Determine activity level (0-4) based on hours spent
            # 0 = no activity, 1 = login only (< 0.5h), 2 = light (0.5-1h), 3 = medium (1-2h), 4 = heavy (>2h)
            hours = activity["total_hours"]
            if activity["login"] or activity["training_sessions"] > 0:
                if hours >= 2.0:
                    level = 4  # Dark green
                elif hours >= 1.0:
                    level = 3  # Medium green
                elif hours >= 0.5:
                    level = 2  # Light green
                else:
                    level = 1  # Very light green (login only or very short session)
            else:
                level = 0  # No activity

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


@router.post("/leaderboard/insights/rank", response_model=LeaderboardRankInsightResponse)
async def leaderboard_rank_insight(
    body: LeaderboardRankInsightRequest,
    current_user=Depends(get_current_user),
):
    """LLM narrative + graph annotations for the current user vs cohort (from client context)."""
    payload = {
        "viewer_id": str(current_user.id),
        "viewer_rank": body.viewer_rank,
        "viewer_xp": body.viewer_xp,
        "viewer_sessions": body.viewer_sessions,
        "viewer_avg_score": body.viewer_avg_score,
        "viewer_best_score": body.viewer_best_score,
        "viewer_streak": body.viewer_streak,
        "cohort_label": body.cohort_label,
        "leading_the_board": body.leading_the_board,
        "axes": body.axes,
    }
    raw = await generate_rank_insight_llm(payload)
    dive: List[InsightSection] = []
    for s in raw.get("deep_dive") or []:
        if isinstance(s, dict):
            dive.append(
                InsightSection(
                    title=str(s.get("title") or "Insight").strip() or "Insight",
                    body=str(s.get("body") or "").strip(),
                )
            )
    return LeaderboardRankInsightResponse(
        headline=str(raw.get("headline") or ""),
        subtitle=str(raw.get("subtitle") or ""),
        graph_annotations=list(raw.get("graph_annotations") or []),
        deep_dive=dive,
        next_actions=list(raw.get("next_actions") or []),
    )


@router.post("/leaderboard/insights/peer", response_model=LeaderboardPeerInsightResponse)
async def leaderboard_peer_insight(
    body: LeaderboardPeerInsightRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Deep profile for another teammate on the org roster."""
    from uuid import UUID

    viewer_id = str(auth.user_id)
    target_id = str(body.target_user_id).strip()
    try:
        target_uuid = UUID(target_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid user id") from exc

    with get_db_session() as db:
        from app.features.team.org_rep_roster import assert_can_view_team_member

        assert_can_view_team_member(
            db,
            viewer_id=auth.user_id,
            target_id=target_uuid,
            org_id=auth.org_id,
        )

    data = GamificationData()

    viewer_sum = await run_in_threadpool(build_gamification_summary, viewer_id)
    target_sum = await run_in_threadpool(build_gamification_summary, target_id)
    sessions = await run_in_threadpool(data.list_scored_sessions_compact, target_id, 24)
    t_name = data.get_profile_name(target_id)

    ctx = {
        "viewer_name": data.get_profile_name(viewer_id),
        "target_name": t_name,
        "viewer": viewer_sum.model_dump(mode="json"),
        "target": target_sum.model_dump(mode="json"),
        "recent_sessions": sessions,
    }
    raw = await generate_peer_insight_llm(ctx)
    return LeaderboardPeerInsightResponse(
        target_name=t_name,
        target_rank=target_sum.rank,
        headline=str(raw.get("headline") or ""),
        their_edge=list(raw.get("their_edge") or []),
        session_story=str(raw.get("session_story") or ""),
        your_playbook=list(raw.get("your_playbook") or []),
        bridge_the_gap=list(raw.get("bridge_the_gap") or []),
    )


@router.post("/leaderboard/insights/rep-coach", response_model=RepCoachInsightResponse)
async def leaderboard_rep_coach_insight(
    body: RepCoachInsightRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Org coach view for a rep: objections, playbook, strengths, how to help (owner/admin/manager)."""
    if auth.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Team coaching insights are only for organization admins and managers",
        )

    target_id = str(body.target_user_id).strip()
    data = GamificationData()

    with get_db_session() as db:
        target = db.query(Profile).filter(Profile.id == target_id).first()
        if not target:
            raise HTTPException(status_code=404, detail="User not found")
        tr = (target.role or "").lower()
        if tr != "salesrep":
            raise HTTPException(
                status_code=400, detail="Coaching profile is only available for sales reps"
            )
        if not auth.org_id or str(target.organization_id) != str(auth.org_id):
            raise HTTPException(status_code=403, detail="Not in your organization")

    team_rank = None
    if auth.org_id:
        team_rows = data.list_team_leaderboard(str(auth.org_id), limit=500)
        for i, r in enumerate(team_rows, start=1):
            if r["user_id"] == target_id:
                team_rank = i
                break

    target_sum = await run_in_threadpool(build_gamification_summary, target_id)
    sessions = await run_in_threadpool(data.list_scored_sessions_compact, target_id, 24)
    t_name = data.get_profile_name(target_id)
    if not sessions:
        return RepCoachInsightResponse(target_name=t_name, target_team_rank=team_rank)

    ctx = {
        "viewer_name": data.get_profile_name(str(auth.user_id)),
        "viewer_role": auth.role,
        "target_name": t_name,
        "target_team_rank": team_rank,
        "target": target_sum.model_dump(mode="json"),
        "recent_sessions": sessions,
    }
    raw = await generate_coach_rep_insight_llm(ctx)
    return RepCoachInsightResponse(
        target_name=t_name,
        target_team_rank=team_rank,
        headline=str(raw.get("headline") or ""),
        doing_well=list(raw.get("doing_well") or []),
        needs_work=list(raw.get("needs_work") or []),
        objections_focus=list(raw.get("objections_focus") or []),
        playbook_coaching=list(raw.get("playbook_coaching") or []),
        analysis=str(raw.get("analysis") or ""),
        coaching_actions=list(raw.get("coaching_actions") or []),
        best_performance_window=str(raw.get("best_performance_window") or ""),
        customer_fit_strengths=list(raw.get("customer_fit_strengths") or []),
    )
