"""
Sync gamification DB work — run via starlette.concurrency.run_in_threadpool from async routes.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Dict, List

from sqlalchemy import and_, func

from app.database import get_db_session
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
from .user_summary import enrich_gamification_summary


def sync_register_login(user_id: str) -> Dict:
    engine = GamificationEngine()
    return engine.register_login(user_id)


def sync_xp_timeseries(user_id: str, days: int) -> List[XpTimeseriesPoint]:
    data = GamificationData()
    points = data.xp_timeseries(user_id, days=days)
    return [XpTimeseriesPoint(date=p["day"].isoformat(), xp=p["xp"]) for p in points]


def sync_list_achievements(user_id: str) -> List[AchievementItem]:
    engine = GamificationEngine()
    engine.evaluate_achievements(user_id)
    data = GamificationData()
    data.ensure_default_achievements()
    rows = data.get_achievements_for_user(user_id)
    out: List[AchievementItem] = []
    for item in rows:
        ach = item["achievement"]
        u = item["user"]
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


def sync_build_leaderboard(
    limit: int, previous_days: int, current_user_id: str
) -> List[LeaderboardEntry]:
    data = GamificationData()
    rows = data.list_leaderboard(limit=limit)
    prev_ranks = data.compute_previous_ranks(days=previous_days, limit=limit)
    current_user_in_results = any(r["user_id"] == current_user_id for r in rows)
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


def sync_get_user_profile_summary(user_id: str) -> GamificationSummary:
    engine = GamificationEngine()
    data = GamificationData()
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
    return enrich_gamification_summary(base, user_id)


def sync_get_user_achievements(user_id: str) -> List[AchievementItem]:
    return sync_list_achievements(user_id)


def sync_user_activity(user_id: str, days: int) -> UserActivityResponse:
    end_date = date.today()
    start_date = end_date - timedelta(days=days)
    with get_db_session() as db:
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
    activity_map: dict = {}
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
