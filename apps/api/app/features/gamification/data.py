"""
Gamification Data Layer (SQLAlchemy)
"""

from __future__ import annotations

import uuid as uuid_lib
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import Date, and_, cast, func, or_

from app.database import get_db_session
from app.features.team.org_rep_roster import (
    invited_accepted_rep_clause,
    profile_is_invited_accepted_rep,
)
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
    def week_activity_flags_mon_sun(self, user_id: str) -> List[bool]:
        """
        Seven booleans Mon–Sun for the current calendar week (ISO week starting Monday).
        True if the user earned training XP that day (voice practice scored), UTC date.
        """
        today = datetime.now(timezone.utc).date()
        monday = today - timedelta(days=today.weekday())
        week_days = [monday + timedelta(days=i) for i in range(7)]
        out: List[bool] = []
        with get_db_session() as db:
            for d in week_days:
                hit = (
                    db.query(XpEvent.id)
                    .filter(
                        XpEvent.user_id == user_id,
                        XpEvent.event_type == "training",
                        cast(XpEvent.created_at, Date) == d,
                    )
                    .first()
                )
                out.append(hit is not None)
        return out

    def get_or_create_user_gamification(self, user_id: str) -> UserGamification:
        uid = uuid_lib.UUID(str(user_id).strip())
        with get_db_session() as db:
            row = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
            if row:
                db.expunge(row)
                return row
            row = UserGamification(user_id=uid)
            db.add(row)
            db.commit()
            db.refresh(row)
            db.expunge(row)
            return row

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
        uid = uuid_lib.UUID(str(user_id).strip())
        with get_db_session() as db:
            existing = (
                db.query(XpEvent)
                .filter(XpEvent.user_id == uid, XpEvent.event_key == event_key)
                .first()
            )
            if existing:
                return False, existing

            ev = XpEvent(
                user_id=uid,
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
        uid = uuid_lib.UUID(str(user_id).strip())
        with get_db_session() as db:
            total = (
                db.query(func.coalesce(func.sum(XpEvent.xp_amount), 0))
                .filter(XpEvent.user_id == uid)
                .scalar()
            )
            return int(total or 0)

    def get_training_stats(self, user_id: str) -> Dict[str, int]:
        """
        Returns total_sessions, average_score, best_score for completed sessions with scores.
        """
        with get_db_session() as db:
            try:
                uid = uuid_lib.UUID(str(user_id).strip())
            except ValueError:
                return {"total_sessions": 0, "average_score": 0, "best_score": 0}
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
                .filter(TrainingSession.user_id == uid)
                .filter(TrainingSession.status != "abandoned")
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

    def get_user_team_rank_by_xp(self, user_id: str, organization_id: str) -> Optional[int]:
        """Rank within the org's invited/accepted rep roster (1-based), or None if not on roster."""
        try:
            org_uuid = uuid_lib.UUID(str(organization_id).strip())
            user_uuid = uuid_lib.UUID(str(user_id).strip())
        except ValueError:
            return None

        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_uuid).first()
            if not profile or not profile_is_invited_accepted_rep(db, profile, org_uuid):
                return None

            me = db.query(UserGamification).filter(UserGamification.user_id == user_uuid).first()
            my_xp = int(me.xp_total or 0) if me else 0
            my_sessions = int(
                db.query(func.count(TrainingSession.id))
                .filter(TrainingSession.user_id == user_uuid)
                .scalar()
                or 0
            )
            my_created_at = profile.created_at

            stats_subq = (
                db.query(
                    TrainingSession.user_id.label("user_id"),
                    func.count(TrainingSession.id).label("total_sessions"),
                )
                .group_by(TrainingSession.user_id)
                .subquery()
            )

            higher_filters = [func.coalesce(UserGamification.xp_total, 0) > my_xp]
            higher_filters.append(
                and_(
                    func.coalesce(UserGamification.xp_total, 0) == my_xp,
                    func.coalesce(stats_subq.c.total_sessions, 0) > my_sessions,
                )
            )
            created_at_tie = and_(
                func.coalesce(UserGamification.xp_total, 0) == my_xp,
                func.coalesce(stats_subq.c.total_sessions, 0) == my_sessions,
            )
            if my_created_at is not None:
                # Match list_team_leaderboard: Profile.created_at.asc() (NULLs last in Postgres).
                higher_filters.append(
                    and_(
                        created_at_tie,
                        Profile.created_at.isnot(None),
                        Profile.created_at < my_created_at,
                    )
                )
            else:
                higher_filters.append(
                    and_(
                        created_at_tie,
                        Profile.created_at.isnot(None),
                    )
                )

            higher = (
                db.query(func.count(Profile.id))
                .outerjoin(UserGamification, UserGamification.user_id == Profile.id)
                .outerjoin(stats_subq, stats_subq.c.user_id == Profile.id)
                .filter(invited_accepted_rep_clause(org_uuid))
                .filter(or_(*higher_filters))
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
                "description": "Maintain a 3-day voice practice streak.",
                "rarity": "common",
                "category": "streak",
                "icon": "Flame",
                "criteria": {"type": "streak_days", "threshold": 3},
                "xp_reward": 25,
            },
            {
                "code": "streak_7",
                "title": "On Fire",
                "description": "Maintain a 7-day voice practice streak.",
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
            {
                "code": "first_hatch_module",
                "title": "Module Cleared",
                "description": "Pass your first Hatch training module.",
                "rarity": "common",
                "category": "training",
                "icon": "BookOpen",
                "criteria": {"type": "hatch_modules", "threshold": 1},
                "xp_reward": 50,
            },
            {
                "code": "hatch_modules_5",
                "title": "Ramp Momentum",
                "description": "Pass 5 Hatch training modules.",
                "rarity": "rare",
                "category": "training",
                "icon": "GraduationCap",
                "criteria": {"type": "hatch_modules", "threshold": 5},
                "xp_reward": 150,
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

    @staticmethod
    def period_start(range_key: str, now: Optional[datetime] = None) -> Optional[datetime]:
        """Start of the current calendar week (Monday), month, or year in UTC; None means all time."""
        now = now or datetime.utcnow()
        day = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if range_key == "week":
            return day - timedelta(days=day.weekday())
        if range_key == "month":
            return day.replace(day=1)
        if range_key == "year":
            return day.replace(month=1, day=1)
        return None

    def list_team_leaderboard(
        self, organization_id: str, limit: int = 200, since: Optional[datetime] = None
    ) -> List[Dict]:
        """
        Sales reps in ``organization_id`` only (caller's org from auth), ranked by XP.

        With ``since``, XP and session stats only count activity from that moment on; streak stays current.
        Sessions are scored, non-abandoned practice runs, the same definition the rep's own board uses.

        Roster = ``salesrep`` profiles with markers: accepted team email invite,
        onboarding_path == \"team\", or account_type == \"team\" (link accept sets these — invitations service).

        Never includes other organizations. Owners/admins/managers are never listed — only reps.
        """
        try:
            org_uuid = uuid_lib.UUID(str(organization_id).strip())
        except ValueError:
            return []

        with get_db_session() as db:
            sessions_q = (
                db.query(
                    TrainingSession.user_id.label("user_id"),
                    func.count(TrainingSession.id).label("total_sessions"),
                    func.coalesce(func.avg(SessionScore.overall_score), 0).label("avg_score"),
                    func.coalesce(func.max(SessionScore.overall_score), 0).label("best_score"),
                )
                .join(SessionScore, SessionScore.session_id == TrainingSession.id)
                .filter(
                    TrainingSession.status != "abandoned",
                    SessionScore.overall_score.isnot(None),
                )
            )
            if since is not None:
                sessions_q = sessions_q.filter(
                    func.coalesce(TrainingSession.completed_at, TrainingSession.started_at) >= since
                )
            stats_subq = sessions_q.group_by(TrainingSession.user_id).subquery()

            if since is not None:
                period_xp = (
                    db.query(
                        XpEvent.user_id.label("user_id"),
                        func.coalesce(func.sum(XpEvent.xp_amount), 0).label("xp"),
                    )
                    .filter(XpEvent.created_at >= since, XpEvent.event_type != "email_streak_risk")
                    .group_by(XpEvent.user_id)
                    .subquery()
                )
                xp_col = func.coalesce(period_xp.c.xp, 0)
            else:
                period_xp = None
                xp_col = func.coalesce(UserGamification.xp_total, 0)

            q = (
                db.query(
                    Profile.id.label("user_id"),
                    Profile.full_name.label("full_name"),
                    xp_col.label("xp_total"),
                    func.coalesce(UserGamification.streak_current, 0).label("streak_current"),
                    func.coalesce(stats_subq.c.total_sessions, 0).label("total_sessions"),
                    func.coalesce(stats_subq.c.avg_score, 0).label("avg_score"),
                    func.coalesce(stats_subq.c.best_score, 0).label("best_score"),
                )
                .outerjoin(UserGamification, UserGamification.user_id == Profile.id)
                .outerjoin(stats_subq, stats_subq.c.user_id == Profile.id)
            )
            if period_xp is not None:
                q = q.outerjoin(period_xp, period_xp.c.user_id == Profile.id)
            q = (
                q.filter(invited_accepted_rep_clause(org_uuid))
                .order_by(
                    xp_col.desc(),
                    func.coalesce(stats_subq.c.total_sessions, 0).desc(),
                    Profile.created_at.asc(),
                )
                .limit(limit)
            )

            rows = q.all()
            out = []
            for r in rows:
                name = r.full_name or f"User {str(r.user_id)[:8]}"
                out.append(
                    {
                        "user_id": str(r.user_id),
                        "name": name,
                        "xp_total": int(r.xp_total or 0),
                        "streak_current": int(r.streak_current or 0),
                        "total_sessions": int(r.total_sessions or 0),
                        "average_score": int(round(float(r.avg_score or 0))),
                        "best_score": int(round(float(r.best_score or 0))),
                    }
                )
            return out

    def compute_previous_ranks_for_users(
        self, user_ids: List[str], days: int = 7
    ) -> Dict[str, int]:
        """
        Approximate previous rank among a fixed set of users (e.g. team roster) using XP minus recent XP.
        """
        if not user_ids:
            return {}
        try:
            uuids = [uuid_lib.UUID(str(u).strip()) for u in user_ids]
        except ValueError:
            return {}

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
                .filter(Profile.id.in_(uuids))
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
                .all()
            )
            prev_rank: Dict[str, int] = {}
            for idx, r in enumerate(rows, start=1):
                prev_rank[str(r.user_id)] = idx
            return prev_rank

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
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(days=days - 1)
        with get_db_session() as db:
            rows = (
                db.query(
                    func.date_trunc("day", XpEvent.created_at).label("day"),
                    func.coalesce(func.sum(XpEvent.xp_amount), 0).label("xp"),
                )
                .filter(
                    XpEvent.user_id == user_id,
                    XpEvent.created_at >= cutoff,
                    XpEvent.event_type != "email_streak_risk",
                )
                .group_by(func.date_trunc("day", XpEvent.created_at))
                .order_by(func.date_trunc("day", XpEvent.created_at).asc())
                .all()
            )

            # Fill missing days
            by_day = {r.day.date(): int(r.xp or 0) for r in rows}
            out = []
            start = now.date() - timedelta(days=days - 1)
            for i in range(days):
                d = start + timedelta(days=i)
                out.append({"day": d, "xp": by_day.get(d, 0)})
            return out

    def list_scored_sessions_compact(self, user_id: str, limit: int = 24) -> List[Dict[str, Any]]:
        """
        Recent completed training sessions with scores — for leaderboard AI peer profiles.
        """
        try:
            uid = uuid_lib.UUID(str(user_id).strip())
        except ValueError:
            return []
        out: List[Dict[str, Any]] = []
        with get_db_session() as db:
            rows = (
                db.query(TrainingSession, SessionScore)
                .join(SessionScore, SessionScore.session_id == TrainingSession.id)
                .filter(TrainingSession.user_id == uid)
                .filter(TrainingSession.status != "abandoned")
                .order_by(
                    TrainingSession.completed_at.desc().nullslast(),
                    TrainingSession.started_at.desc(),
                )
                .limit(limit)
                .all()
            )
            for ts, sc in rows:
                meta = ts.session_metadata if isinstance(ts.session_metadata, dict) else {}
                strs = sc.strengths or []
                impr = sc.improvements or []
                out.append(
                    {
                        "completed_at": ts.completed_at.isoformat() if ts.completed_at else None,
                        "overall": float(sc.overall_score or 0),
                        "scenario": meta.get("scenario_title") or meta.get("mode"),
                        "strengths_sample": [str(x) for x in strs[:3]],
                        "improvements_sample": [str(x) for x in impr[:3]],
                    }
                )
        return out
