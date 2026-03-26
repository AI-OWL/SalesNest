"""
Gamification Data Layer (SQLAlchemy)
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from sqlalchemy import case, func

from app.database import get_db_session
from app.models import (
    Achievement,
    Profile,
    SessionScore,
    TrainingSession,
    UserAchievement,
    UserGamification,
    XpEvent,
)


class GamificationData:
    def get_or_create_user_gamification(self, user_id: str) -> Dict[str, Optional[int]]:
        """
        Return gamification stats as primitives.

        Note: we cannot return the SQLAlchemy model instance because `get_db_session()`
        commits (and therefore expires attributes) before the caller uses the values,
        which triggers `DetachedInstanceError`.
        """
        with get_db_session() as db:
            row = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            if not row:
                row = UserGamification(user_id=user_id)
                db.add(row)
                # values may still be defaults; flush to ensure INSERT before commit
                db.flush()

            return {
                "xp_total": int(getattr(row, "xp_total", None) or 0),
                "level": int(getattr(row, "level", None) or 1),
                "xp_in_level": int(getattr(row, "xp_in_level", None) or 0),
                "xp_to_next": int(getattr(row, "xp_to_next", None) or 100),
                "streak_current": int(getattr(row, "streak_current", None) or 0),
                "streak_longest": int(getattr(row, "streak_longest", None) or 0),
            }

    def upsert_xp_event(
        self,
        *,
        user_id: str,
        event_key: str,
        event_type: str,
        xp_amount: int,
        source_type: Optional[str] = None,
        source_id: Optional[str] = None,
        metadata: Optional[dict] = None,
    ) -> Tuple[bool, Optional[XpEvent]]:
        """
        Insert XP event if it doesn't exist (idempotent).
        Returns (created, event_or_none).
        """
        metadata = metadata or {}
        with get_db_session() as db:
            existing = (
                db.query(XpEvent)
                .filter(XpEvent.user_id == user_id, XpEvent.event_key == event_key)
                .first()
            )
            if existing:
                return False, existing

            ev = XpEvent(
                user_id=user_id,
                event_key=event_key,
                event_type=event_type,
                source_type=source_type,
                source_id=source_id,
                xp_amount=xp_amount,
                event_metadata=metadata,
            )
            db.add(ev)
            db.commit()
            db.refresh(ev)
            return True, ev

    def sum_user_xp(self, user_id: str) -> int:
        with get_db_session() as db:
            total = (
                db.query(func.coalesce(func.sum(XpEvent.xp_amount), 0))
                .filter(XpEvent.user_id == user_id)
                .scalar()
            )
            return int(total or 0)

    def get_training_stats(self, user_id: str) -> Dict[str, int]:
        """
        Returns total_sessions, average_score, best_score for completed sessions with scores.
        """
        with get_db_session() as db:
            q = (
                db.query(
                    func.count(TrainingSession.id).label("total_sessions"),
                    func.coalesce(func.avg(SessionScore.overall_score), 0).label("avg_score"),
                    func.coalesce(func.max(SessionScore.overall_score), 0).label("best_score"),
                )
                .join(
                    SessionScore,
                    SessionScore.session_id == TrainingSession.id,
                    isouter=True,
                )
                .filter(TrainingSession.user_id == user_id)
            )
            row = q.first()
            total_sessions = int(row.total_sessions or 0)
            avg_score = int(float(row.avg_score or 0))
            best_score = int(float(row.best_score or 0))
            return {
                "total_sessions": total_sessions,
                "average_score": avg_score,
                "best_score": best_score,
            }

    def get_user_rank_by_xp(self, user_id: str) -> int:
        """
        Rank is 1 + number of users with strictly greater xp_total.
        """
        with get_db_session() as db:
            me = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            my_xp = int(me.xp_total or 0) if me else 0

            higher = (
                db.query(func.count(UserGamification.user_id))
                .filter(UserGamification.xp_total > my_xp)
                .scalar()
            ) or 0
            return int(higher) + 1

    def get_profile_name(self, user_id: str) -> str:
        with get_db_session() as db:
            p = db.query(Profile).filter(Profile.id == user_id).first()
            if not p:
                return "Unknown"
            return p.full_name or (
                p.email.split("@")[0] if p.email and "@" in p.email else str(p.id)[:8]
            )

    def ensure_default_achievements(self) -> None:
        defaults = [
            {
                "code": "first_login",
                "title": "Welcome Aboard",
                "description": "Log in for the first time.",
                "rarity": "common",
                "category": "streak",
                "icon": "Sparkles",
                "criteria": {"type": "login_count", "threshold": 1},
                "xp_reward": 25,
            },
            {
                "code": "streak_3",
                "title": "Getting Warm",
                "description": "Maintain a 3-day login streak.",
                "rarity": "common",
                "category": "streak",
                "icon": "Flame",
                "criteria": {"type": "streak_days", "threshold": 3},
                "xp_reward": 25,
            },
            {
                "code": "streak_7",
                "title": "On Fire",
                "description": "Maintain a 7-day login streak.",
                "rarity": "rare",
                "category": "streak",
                "icon": "Flame",
                "criteria": {"type": "streak_days", "threshold": 7},
                "xp_reward": 75,
            },
            {
                "code": "first_training",
                "title": "First Practice",
                "description": "Complete your first voice training session.",
                "rarity": "common",
                "category": "training",
                "icon": "MessageSquare",
                "criteria": {"type": "training_sessions", "threshold": 1},
                "xp_reward": 50,
            },
            {
                "code": "training_10",
                "title": "Consistency",
                "description": "Complete 10 training sessions.",
                "rarity": "rare",
                "category": "training",
                "icon": "Target",
                "criteria": {"type": "training_sessions", "threshold": 10},
                "xp_reward": 150,
            },
            {
                "code": "score_90",
                "title": "Crushed It",
                "description": "Score 90+ overall in a session.",
                "rarity": "epic",
                "category": "performance",
                "icon": "Trophy",
                "criteria": {"type": "best_score_at_least", "threshold": 90},
                "xp_reward": 200,
            },
        ]

        with get_db_session() as db:
            existing_codes = {c for (c,) in db.query(Achievement.code).all()}
            for a in defaults:
                if a["code"] in existing_codes:
                    continue
                db.add(
                    Achievement(
                        code=a["code"],
                        title=a["title"],
                        description=a["description"],
                        rarity=a["rarity"],
                        category=a["category"],
                        icon=a.get("icon"),
                        criteria=a["criteria"],
                        xp_reward=a["xp_reward"],
                    )
                )

    def get_achievements_for_user(self, user_id: str) -> List[Dict]:
        with get_db_session() as db:
            rows = (
                db.query(Achievement, UserAchievement)
                .join(
                    UserAchievement,
                    (UserAchievement.achievement_id == Achievement.id)
                    & (UserAchievement.user_id == user_id),
                    isouter=True,
                )
                .order_by(
                    Achievement.category.asc(),
                    Achievement.rarity.asc(),
                    Achievement.title.asc(),
                )
                .all()
            )
            out = []
            for ach, uach in rows:
                # Extract all attributes while still in session to avoid DetachedInstanceError
                out.append(
                    {
                        "achievement": {
                            "id": str(ach.id),
                            "code": ach.code,
                            "title": ach.title,
                            "description": ach.description,
                            "rarity": ach.rarity,
                            "category": ach.category,
                            "icon": ach.icon,
                            "xp_reward": int(ach.xp_reward or 0),
                            "criteria": ach.criteria or {},
                        },
                        "user": (
                            {
                                "id": str(uach.id) if uach else None,
                                "unlocked_at": uach.unlocked_at if uach else None,
                                "progress": int(uach.progress or 0) if uach else 0,
                                "max_progress": (int(uach.max_progress or 0) if uach else 0),
                            }
                            if uach
                            else None
                        ),
                    }
                )
            return out

    def upsert_user_achievement_progress(
        self,
        user_id: str,
        achievement_id: str,
        *,
        progress: int,
        max_progress: int,
        unlock: bool,
    ) -> UserAchievement:
        with get_db_session() as db:
            row = (
                db.query(UserAchievement)
                .filter(
                    UserAchievement.user_id == user_id,
                    UserAchievement.achievement_id == achievement_id,
                )
                .first()
            )
            if not row:
                row = UserAchievement(
                    user_id=user_id,
                    achievement_id=achievement_id,
                    progress=progress,
                    max_progress=max_progress,
                )
                db.add(row)

            row.progress = progress
            row.max_progress = max_progress
            if unlock and not row.unlocked_at:
                row.unlocked_at = datetime.utcnow()
            db.commit()
            db.refresh(row)
            return row

    def list_leaderboard(self, limit: int = 50) -> List[Dict]:
        """
        Returns leaderboard entries joined from profiles, training stats, and gamification.
        Includes ALL users from profiles table, even if they have no gamification data.
        """
        with get_db_session() as db:
            # Aggregate training stats - include all users even without sessions
            stats_subq = (
                db.query(
                    TrainingSession.user_id.label("user_id"),
                    func.count(TrainingSession.id).label("total_sessions"),
                    func.coalesce(func.avg(SessionScore.overall_score), 0).label("avg_score"),
                    func.coalesce(func.max(SessionScore.overall_score), 0).label("best_score"),
                )
                .join(
                    SessionScore,
                    SessionScore.session_id == TrainingSession.id,
                    isouter=True,
                )
                .group_by(TrainingSession.user_id)
                .subquery()
            )

            # Query ALL profiles, with LEFT JOINs to include users without gamification data
            q = (
                db.query(
                    Profile.id.label("user_id"),
                    Profile.full_name.label("full_name"),
                    func.coalesce(UserGamification.xp_total, 0).label("xp_total"),
                    func.coalesce(UserGamification.streak_current, 0).label("streak_current"),
                    func.coalesce(stats_subq.c.total_sessions, 0).label("total_sessions"),
                    func.coalesce(stats_subq.c.avg_score, 0).label("avg_score"),
                    func.coalesce(stats_subq.c.best_score, 0).label("best_score"),
                )
                .outerjoin(UserGamification, UserGamification.user_id == Profile.id)
                .outerjoin(stats_subq, stats_subq.c.user_id == Profile.id)
                .order_by(
                    func.coalesce(UserGamification.xp_total, 0).desc(),
                    func.coalesce(stats_subq.c.total_sessions, 0).desc(),
                    Profile.created_at.asc(),
                )
                .limit(limit)
            )

            rows = q.all()
            out = []
            for r in rows:
                # Use full_name or fallback to user_id prefix
                # Note: We don't query email here to avoid potential column issues
                name = r.full_name or f"User {str(r.user_id)[:8]}"

                out.append(
                    {
                        "user_id": str(r.user_id),
                        "name": name,
                        "xp_total": int(r.xp_total or 0),
                        "streak_current": int(r.streak_current or 0),
                        "total_sessions": int(r.total_sessions or 0),
                        "average_score": int(float(r.avg_score or 0)),
                        "best_score": int(float(r.best_score or 0)),
                    }
                )
            return out

    def compute_previous_ranks(self, days: int = 7, limit: int = 50) -> Dict[str, int]:
        """
        Approximate previous rank by subtracting XP earned in the last N days
        from current total XP, then ranking.
        """
        cutoff = datetime.utcnow() - timedelta(days=days)
        with get_db_session() as db:
            xp_recent_subq = (
                db.query(
                    XpEvent.user_id.label("user_id"),
                    func.coalesce(func.sum(XpEvent.xp_amount), 0).label("xp_recent"),
                )
                .filter(XpEvent.created_at >= cutoff)
                .group_by(XpEvent.user_id)
                .subquery()
            )

            rows = (
                db.query(
                    Profile.id.label("user_id"),
                    (
                        func.coalesce(UserGamification.xp_total, 0)
                        - func.coalesce(xp_recent_subq.c.xp_recent, 0)
                    ).label("xp_prev"),
                )
                .join(
                    UserGamification,
                    UserGamification.user_id == Profile.id,
                    isouter=True,
                )
                .join(xp_recent_subq, xp_recent_subq.c.user_id == Profile.id, isouter=True)
                .order_by(
                    (
                        func.coalesce(UserGamification.xp_total, 0)
                        - func.coalesce(xp_recent_subq.c.xp_recent, 0)
                    ).desc(),
                    Profile.created_at.asc(),
                )
                .limit(limit)
                .all()
            )
            prev_rank = {}
            for idx, r in enumerate(rows, start=1):
                prev_rank[str(r.user_id)] = idx
            return prev_rank

    def xp_timeseries(self, user_id: str, days: int = 30) -> List[Dict]:
        cutoff = datetime.utcnow() - timedelta(days=days - 1)
        with get_db_session() as db:
            rows = (
                db.query(
                    func.date_trunc("day", XpEvent.created_at).label("day"),
                    func.coalesce(func.sum(XpEvent.xp_amount), 0).label("xp"),
                )
                .filter(XpEvent.user_id == user_id, XpEvent.created_at >= cutoff)
                .group_by(func.date_trunc("day", XpEvent.created_at))
                .order_by(func.date_trunc("day", XpEvent.created_at).asc())
                .all()
            )

            # Fill missing days
            by_day = {r.day.date(): int(r.xp or 0) for r in rows}
            out = []
            start = date.today() - timedelta(days=days - 1)
            for i in range(days):
                d = start + timedelta(days=i)
                out.append({"day": d, "xp": by_day.get(d, 0)})
            return out

    def week_activity_flags_mon_sun(self, user_id: str) -> List[bool]:
        """
        Mon–Sun (UTC week): True if the user completed a training session that day.

        This keeps streak visuals aligned to *practice calls* (not app logins).
        Day boundaries use the calendar date in UTC (not the DB/session timezone).
        """
        today = datetime.now(timezone.utc).date()
        monday = today - timedelta(days=today.weekday())
        start_utc = datetime.combine(monday, time.min, tzinfo=timezone.utc)
        end_utc = start_utc + timedelta(days=7)

        utc_day_train = func.date(func.timezone("UTC", TrainingSession.completed_at))

        with get_db_session() as db:
            train_days = {
                r[0]
                for r in db.query(utc_day_train)
                .filter(
                    TrainingSession.user_id == user_id,
                    TrainingSession.status == "completed",
                    TrainingSession.completed_at.isnot(None),
                    TrainingSession.completed_at >= start_utc,
                    TrainingSession.completed_at < end_utc,
                )
                .distinct()
                .all()
                if r[0] is not None
            }

        active = train_days
        return [monday + timedelta(days=i) in active for i in range(7)]
