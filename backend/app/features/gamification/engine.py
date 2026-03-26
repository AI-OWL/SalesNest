"""
Gamification Engine

Rules:
- Award XP on login (once per day) and maintain streak (daily)
- Award XP on training scoring (idempotent per session_id)
- Compute level from total XP using a Duolingo-ish curve
- Unlock achievements based on streak, sessions, and best score
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple

from app.database import get_db_session
from app.models import Achievement, SessionScore, TrainingSession, UserGamification

from .data import GamificationData


def xp_required_for_level(level: int) -> int:
    """
    XP needed to advance from `level` to `level+1`.
    Simple increasing curve (fast early levels, slower later levels).
    """
    level = max(1, int(level))
    return int(100 + (level - 1) * 25 + (level - 1) ** 2 * 2)


def level_from_total_xp(total_xp: int) -> Tuple[int, int, int]:
    """
    Returns (level, xp_in_level, xp_to_next).
    Level starts at 1.
    """
    total = max(0, int(total_xp))
    level = 1
    remaining = total
    while True:
        req = xp_required_for_level(level)
        if remaining < req:
            return level, remaining, req
        remaining -= req
        level += 1


class GamificationEngine:
    def __init__(self):
        self.data = GamificationData()
        # Ensure achievement definitions exist
        self.data.ensure_default_achievements()

    def get_or_create_stats(self, user_id: str) -> Dict[str, Optional[int]]:
        return self.data.get_or_create_user_gamification(user_id)

    def _recompute_and_persist_level(self, user_id: str, db=None) -> UserGamification:
        """
        Recompute and persist level for a user.
        If db is provided, use it; otherwise create a new session.
        """
        if db is None:
            with get_db_session() as session:
                return self._recompute_and_persist_level(user_id, db=session)

        row = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
        if not row:
            row = UserGamification(user_id=user_id)
            db.add(row)
            db.flush()

        # Source of truth: ledger sum - query within the same session
        from sqlalchemy import func

        from app.models import XpEvent

        total = (
            db.query(func.coalesce(func.sum(XpEvent.xp_amount), 0))
            .filter(XpEvent.user_id == user_id)
            .scalar()
            or 0
        )

        level, xp_in_level, xp_to_next = level_from_total_xp(total)
        row.xp_total = total
        row.level = level
        row.xp_in_level = xp_in_level
        row.xp_to_next = xp_to_next

        # Keep streak_current consistent with UTC day progression.
        # `last_login_date` is treated as "last completed training day" for streak purposes.
        today = datetime.now(timezone.utc).date()
        yesterday = today - timedelta(days=1)
        if row.last_login_date is None or row.last_login_date < yesterday:
            row.streak_current = 0
        else:
            # If legacy data set `last_login_date` from logins, validate it corresponds
            # to an actual completed training day. This keeps streaks aligned to practice.
            from sqlalchemy import func

            training_day_exists = (
                db.query(func.count(TrainingSession.id))
                .filter(
                    TrainingSession.user_id == user_id,
                    TrainingSession.status == "completed",
                    TrainingSession.completed_at.isnot(None),
                    func.date(func.timezone("UTC", TrainingSession.completed_at))
                    == row.last_login_date,
                )
                .scalar()
                or 0
            ) > 0
            if not training_day_exists:
                row.streak_current = 0
        db.commit()  # Ensure changes are persisted
        db.refresh(row)
        return row

    def register_login(self, user_id: str, login_xp: int = 10) -> Dict:
        """
        Award XP once per day.

        Streaks are maintained only from *completed training calls* (see `award_training_xp_from_score`),
        so this endpoint intentionally does not mutate `streak_current` / `last_login_date`.
        """
        today = datetime.now(timezone.utc).date()
        streak_was_reset = False

        with get_db_session() as db:
            # Query or create stats within this session to avoid DetachedInstanceError
            stats = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            if not stats:
                stats = UserGamification(user_id=user_id)
                db.add(stats)
                db.flush()
            # No streak mutation here.
            db.commit()

        # Idempotent daily login XP
        event_key = f"login:{today.isoformat()}"
        created, _ = self.data.upsert_xp_event(
            user_id=user_id,
            event_key=event_key,
            event_type="login",
            source_type="auth",
            source_id=today.isoformat(),
            xp_amount=login_xp,
            metadata={"date": today.isoformat()},
        )

        # Recompute totals/level from ledger
        updated = self._recompute_and_persist_level(user_id)

        # Evaluate achievements (may award additional XP)
        unlocked = self.evaluate_achievements(user_id)
        if unlocked:
            updated = self._recompute_and_persist_level(user_id)

        # Extract values in a new session to avoid detached instance issues
        with get_db_session() as db:
            final_stats = (
                db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            )
            if not final_stats:
                # Fallback if somehow stats don't exist
                return {
                    "xp_awarded": login_xp if created else 0,
                    "streak_current": 0,
                    "streak_longest": 0,
                    "level": 1,
                    "xp_total": 0,
                    "xp_in_level": 0,
                    "xp_to_next": 100,
                    "achievements_unlocked": unlocked,
                    "streak_was_reset": False,
                }

            # Extract all values while in session
            result = {
                "xp_awarded": login_xp if created else 0,
                "streak_current": int(final_stats.streak_current or 0),
                "streak_longest": int(final_stats.streak_longest or 0),
                "level": int(final_stats.level),
                "xp_total": int(final_stats.xp_total),
                "xp_in_level": int(final_stats.xp_in_level),
                "xp_to_next": int(final_stats.xp_to_next),
                "achievements_unlocked": unlocked,
                "streak_was_reset": streak_was_reset,
            }

        return result

    def award_training_xp_from_score(self, session_id: str) -> Dict:
        """
        Award XP based on a session's overall score.
        Idempotent per session_id.
        """
        with get_db_session() as db:
            session = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
            if not session:
                return {"xp_awarded": 0, "reason": "session_not_found"}
            user_id = str(session.user_id)

            score = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
            overall = int(float(score.overall_score or 0)) if score else 0

            # Treat session's completed_at as the streak day source.
            if session.completed_at is not None:
                training_date = (
                    session.completed_at.astimezone(timezone.utc).date()
                    if session.completed_at.tzinfo is not None
                    else session.completed_at.date()
                )
            else:
                training_date = datetime.now(timezone.utc).date()

        # Mirror frontend display logic: round(overall * 0.75)
        xp_amount = max(0, int(round(overall * 0.75)))
        xp_amount = min(xp_amount, 150)  # hard cap to prevent runaway

        created, _ = self.data.upsert_xp_event(
            user_id=user_id,
            event_key=f"training_score:{session_id}",
            event_type="training",
            source_type="training_session",
            source_id=session_id,
            xp_amount=xp_amount,
            metadata={"overall_score": overall},
        )

        # Only advance streaks when this scoring event is created first-time.
        # This ensures streaks are taken only after the user actually completes training.
        if created:
            from sqlalchemy import func

            with get_db_session() as db:
                stats = (
                    db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
                )
                if not stats:
                    stats = UserGamification(user_id=user_id)
                    db.add(stats)
                    db.flush()

                last_day = stats.last_login_date  # treated as last completed training day

                # If legacy data wrote last_login_date from logins, validate it corresponds to a real training day.
                if last_day is not None:
                    training_day_exists = (
                        db.query(func.count(TrainingSession.id))
                        .filter(
                            TrainingSession.user_id == user_id,
                            TrainingSession.status == "completed",
                            TrainingSession.completed_at.isnot(None),
                            func.date(func.timezone("UTC", TrainingSession.completed_at))
                            == last_day,
                        )
                        .scalar()
                        or 0
                    ) > 0
                    if not training_day_exists:
                        last_day = None
                        stats.streak_current = 0

                yesterday = training_date - timedelta(days=1)
                if last_day == training_date:
                    # Already counted this day.
                    pass
                elif last_day == yesterday:
                    stats.streak_current = int(stats.streak_current or 0) + 1
                else:
                    stats.streak_current = 1

                stats.last_login_date = training_date
                stats.streak_longest = max(
                    int(stats.streak_longest or 0), int(stats.streak_current or 0)
                )

                db.commit()

        updated = self._recompute_and_persist_level(user_id)
        unlocked = self.evaluate_achievements(user_id)
        if unlocked:
            updated = self._recompute_and_persist_level(user_id)

        return {
            "xp_awarded": xp_amount if created else 0,
            "overall_score": overall,
            "level": int(updated.level),
            "xp_total": int(updated.xp_total),
            "xp_in_level": int(updated.xp_in_level),
            "xp_to_next": int(updated.xp_to_next),
            "achievements_unlocked": unlocked,
        }

    def evaluate_achievements(self, user_id: str) -> List[str]:
        """
        Updates achievement progress and unlocks new achievements.
        Returns list of achievement codes unlocked in this evaluation pass.
        """
        # Ensure definitions exist
        self.data.ensure_default_achievements()

        training_stats = self.data.get_training_stats(user_id)

        # Query everything within a single session to avoid DetachedInstanceError
        with get_db_session() as db:
            from sqlalchemy import func

            from app.models import UserGamification, XpEvent

            # Get stats within this session
            stats = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
            if not stats:
                stats = UserGamification(user_id=user_id)
                db.add(stats)
                db.flush()

            # Access stats attributes while still in session
            current_streak = int(stats.streak_current or 0)

            # Get login count
            login_count = (
                db.query(func.count(XpEvent.id))
                .filter(XpEvent.user_id == user_id, XpEvent.event_type == "login")
                .scalar()
            ) or 0

            # Get achievements and extract all attributes while still in session
            achievement_rows = db.query(Achievement).all()
            achievements = []
            for ach in achievement_rows:
                achievements.append(
                    {
                        "id": str(ach.id),
                        "code": ach.code,
                        "criteria": ach.criteria or {},
                        "xp_reward": int(ach.xp_reward or 0),
                    }
                )

        total_sessions = int(training_stats["total_sessions"])
        best_score = int(training_stats["best_score"])

        unlocked_codes: List[str] = []

        for ach in achievements:
            crit = ach["criteria"]
            crit_type = crit.get("type")
            threshold = int(crit.get("threshold") or 0)

            progress = 0
            max_progress = threshold if threshold > 0 else 0
            unlock = False

            if crit_type == "login_count":
                progress = min(login_count, threshold) if threshold else login_count
                unlock = login_count >= threshold if threshold else login_count > 0
            elif crit_type == "streak_days":
                progress = min(current_streak, threshold) if threshold else current_streak
                unlock = current_streak >= threshold if threshold else current_streak > 0
            elif crit_type == "training_sessions":
                progress = min(total_sessions, threshold) if threshold else total_sessions
                unlock = total_sessions >= threshold if threshold else total_sessions > 0
            elif crit_type == "best_score_at_least":
                progress = min(best_score, threshold) if threshold else best_score
                max_progress = threshold if threshold else 100
                unlock = best_score >= threshold if threshold else best_score > 0
            else:
                continue

            urow = self.data.upsert_user_achievement_progress(
                user_id,
                ach["id"],
                progress=progress,
                max_progress=max_progress,
                unlock=unlock,
            )

            # If just unlocked, award XP reward (idempotent)
            if unlock and ach["xp_reward"] and ach["xp_reward"] > 0:
                created, _ = self.data.upsert_xp_event(
                    user_id=user_id,
                    event_key=f"achievement:{ach['code']}",
                    event_type="achievement",
                    source_type="achievement",
                    source_id=ach["code"],
                    xp_amount=ach["xp_reward"],
                    metadata={"achievement_code": ach["code"]},
                )
                if created:
                    unlocked_codes.append(ach["code"])

        return unlocked_codes
