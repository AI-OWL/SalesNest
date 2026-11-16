"""
Gamification Engine

Rules:
- Award XP on login (once per day) and maintain streak (daily)
- Award XP on training scoring (idempotent per session_id)
- Award XP on Hatch module pass (idempotent per user+module)
- Compute level from total XP using a Duolingo-ish curve
- Unlock achievements based on streak, sessions, hatch modules, and best score
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Set, Tuple

from sqlalchemy import func

from app.database import get_db_session
from app.models import (
    Achievement,
    HatchEnrollment,
    HatchModuleProgress,
    SessionScore,
    TrainingSession,
    UserGamification,
    XpEvent,
)

from .data import GamificationData
from .xp_ledger import (
    coerce_user_uuid,
    xp_from_hatch_module_pass,
    xp_from_objections_overcome,
    xp_from_overall_score,
    xp_total_for_user,
)


def _gamification_row(db, user_id: object) -> UserGamification:
    """Look up UserGamification by UUID so string vs UUID filters cannot miss the row."""
    uid = coerce_user_uuid(user_id)
    row = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
    if not row:
        row = UserGamification(user_id=uid)
        db.add(row)
        db.flush()
    return row


logger = logging.getLogger(__name__)


def voice_practice_streak_from_dates(practice_dates: Set[date], today: date) -> int:
    """
    Consecutive calendar days with voice practice, Snapchat-style.
    Streak is alive only if the last practice was today or yesterday; any older gap resets to 0.
    """
    if not practice_dates:
        return 0
    last = max(practice_dates)
    if last < today - timedelta(days=1):
        return 0
    streak = 0
    d = last
    while d in practice_dates:
        streak += 1
        d -= timedelta(days=1)
    return streak


def _training_practice_dates_for_user(db, user_id: str) -> Set[date]:
    uid = coerce_user_uuid(user_id)
    rows = (
        db.query(func.date(XpEvent.created_at))
        .filter(XpEvent.user_id == uid, XpEvent.event_type == "training")
        .distinct()
        .all()
    )
    out: Set[date] = set()
    for r in rows:
        if r[0] is not None:
            out.add(r[0])
    return out


def _course_practice_dates_for_user(db, user_id: str) -> Set[date]:
    """
    Distinct UTC calendar dates where the learner touched Hatch course progress.
    """
    rows = (
        db.query(func.date(HatchModuleProgress.updated_at))
        .join(
            HatchEnrollment,
            HatchEnrollment.id == HatchModuleProgress.enrollment_id,
        )
        .filter(
            HatchEnrollment.user_id == coerce_user_uuid(user_id),
            HatchModuleProgress.updated_at.isnot(None),
        )
        .distinct()
        .all()
    )
    out: Set[date] = set()
    for r in rows:
        if r[0] is not None:
            out.add(r[0])
    return out


def trained_dates_for_user(db, user_id: str) -> Set[date]:
    """
    Union of voice/call training dates + course-learning touch dates.
    Single source of truth for "trained day" streaks (sidebar + analytics).
    """
    return _training_practice_dates_for_user(db, user_id) | _course_practice_dates_for_user(
        db, user_id
    )


# Back-compat alias for internal callers.
_trained_dates_for_user = trained_dates_for_user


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

    def get_or_create_stats(self, user_id: str) -> UserGamification:
        return self.data.get_or_create_user_gamification(user_id)

    def sync_voice_practice_streak(self, user_id: str, db=None) -> int:
        """
        Recompute streak_current from trained-day activity:
        - scored training XP events (event_type=training), and
        - Hatch course progress touches (module progress updated_at).
        Persists streak_longest. Uses UTC calendar dates.
        """
        today = datetime.now(timezone.utc).date()
        if db is None:
            with get_db_session() as session:
                return self.sync_voice_practice_streak(user_id, db=session)

        row = _gamification_row(db, user_id)

        dates = _trained_dates_for_user(db, user_id)
        streak = voice_practice_streak_from_dates(dates, today)
        row.streak_current = streak
        row.streak_longest = max(int(row.streak_longest or 0), streak)
        db.commit()
        db.refresh(row)
        return streak

    def _recompute_and_persist_level(self, user_id: str, db=None) -> UserGamification:
        """
        Recompute and persist level for a user.
        If db is provided, use it; otherwise create a new session.
        """
        if db is None:
            with get_db_session() as session:
                return self._recompute_and_persist_level(user_id, db=session)

        uid = coerce_user_uuid(user_id)
        row = _gamification_row(db, uid)

        # Ledger, saved total, and scored-session reconstruction — never write a lower value.
        computed = xp_total_for_user(db, uid)
        total = max(computed, int(row.xp_total or 0))

        level, xp_in_level, xp_to_next = level_from_total_xp(total)
        row.xp_total = total
        row.level = level
        row.xp_in_level = xp_in_level
        row.xp_to_next = xp_to_next
        db.commit()  # Ensure changes are persisted
        db.refresh(row)
        return row

    def register_login(self, user_id: str, login_xp: int = 10) -> Dict:
        """
        Award XP once per day. Streak is driven by trained-day activity (sessions + course touches).
        """
        today = datetime.now(timezone.utc).date()

        uid = coerce_user_uuid(user_id)

        with get_db_session() as db:
            stats = _gamification_row(db, uid)

            if stats.last_login_date != today:
                stats.last_login_date = today
            db.commit()

        # Refresh streak from training ledger (resets to 0 if a day was missed)
        self.sync_voice_practice_streak(user_id)

        with get_db_session() as db:
            previous_xp_total = int(
                db.query(func.coalesce(func.sum(XpEvent.xp_amount), 0))
                .filter(XpEvent.user_id == uid)
                .scalar()
                or 0
            )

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
        self._recompute_and_persist_level(user_id)

        # Evaluate achievements (may award additional XP)
        unlocked = self.evaluate_achievements(user_id)
        if unlocked:
            self._recompute_and_persist_level(user_id)

        # Extract values in a new session to avoid detached instance issues
        with get_db_session() as db:
            final_stats = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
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
            }

        try:
            from hatch.notifications.rep_inbox import maybe_notify_gamification_side_effects

            from app.models.profiles import Profile

            with get_db_session() as db:
                rep = db.query(Profile).filter(Profile.id == uid).first()
                if rep:
                    maybe_notify_gamification_side_effects(
                        db,
                        rep_profile=rep,
                        previous_xp_total=previous_xp_total,
                        new_xp_total=int(result["xp_total"]),
                        streak_count=int(result["streak_current"]),
                        achievements_unlocked=unlocked,
                        batch_key=f"login:{today.isoformat()}",
                    )
                    db.commit()
        except Exception:
            logger.exception("Login gamification notifications failed user=%s", user_id)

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
            uid = coerce_user_uuid(user_id)

            score = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
            overall = int(float(score.overall_score or 0)) if score else 0
            overcome = 0
            if score and isinstance(score.feedback, dict):
                objections = score.feedback.get("objections") or {}
                if isinstance(objections, dict):
                    try:
                        overcome = int(objections.get("total_overcome") or 0)
                    except (TypeError, ValueError):
                        overcome = 0
                    details = objections.get("details")
                    if isinstance(details, list) and details:
                        overcome = sum(
                            1
                            for d in details
                            if isinstance(d, dict) and d.get("overcome")
                        )

        base_xp = xp_from_overall_score(overall)
        objection_bonus = xp_from_objections_overcome(overcome)
        xp_amount = base_xp + objection_bonus

        with get_db_session() as db:
            previous_xp_total = int(
                db.query(func.coalesce(func.sum(XpEvent.xp_amount), 0))
                .filter(XpEvent.user_id == uid)
                .scalar()
                or 0
            )

        created, _ = self.data.upsert_xp_event(
            user_id=user_id,
            event_key=f"training_score:{session_id}",
            event_type="training",
            source_type="training_session",
            source_id=session_id,
            xp_amount=xp_amount,
            metadata={
                "overall_score": overall,
                "objections_overcome": overcome,
                "objection_bonus_xp": objection_bonus,
                "base_xp": base_xp,
            },
        )

        self.sync_voice_practice_streak(user_id)
        self._recompute_and_persist_level(user_id)
        unlocked = self.evaluate_achievements(user_id)
        if unlocked:
            self._recompute_and_persist_level(user_id)

        with get_db_session() as db:
            final_stats = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
            if not final_stats:
                return {
                    "xp_awarded": xp_amount if created else 0,
                    "overall_score": overall,
                    "level": 1,
                    "xp_total": previous_xp_total + (xp_amount if created else 0),
                    "xp_in_level": 0,
                    "xp_to_next": 100,
                    "achievements_unlocked": unlocked,
                }

            result = {
                "xp_awarded": xp_amount if created else 0,
                "overall_score": overall,
                "level": int(final_stats.level or 1),
                "xp_total": int(final_stats.xp_total or 0),
                "xp_in_level": int(final_stats.xp_in_level or 0),
                "xp_to_next": int(final_stats.xp_to_next or 0),
                "achievements_unlocked": unlocked,
            }
            streak = int(final_stats.streak_current or 0)

        try:
            from hatch.notifications.rep_inbox import maybe_notify_gamification_side_effects

            from app.models.profiles import Profile

            with get_db_session() as db:
                rep = db.query(Profile).filter(Profile.id == uid).first()
                if rep:
                    maybe_notify_gamification_side_effects(
                        db,
                        rep_profile=rep,
                        previous_xp_total=previous_xp_total,
                        new_xp_total=int(result["xp_total"]),
                        streak_count=streak,
                        achievements_unlocked=unlocked,
                        batch_key=str(session_id),
                    )
                    db.commit()
        except Exception:
            logger.exception("Gamification notification side effects failed user=%s", user_id)

        return result

    def award_hatch_module_xp(
        self,
        user_id: str,
        module_id: str,
        *,
        difficulty: Optional[str] = None,
        module_score: Optional[float] = None,
        course_id: Optional[str] = None,
    ) -> Dict:
        """Award portal XP when a Hatch module is passed. Idempotent per user+module."""
        uid = coerce_user_uuid(user_id)
        mid = str(module_id).strip()
        if not mid:
            return {"xp_awarded": 0, "reason": "missing_module_id"}

        xp_amount = xp_from_hatch_module_pass(
            difficulty=difficulty,
            module_score=module_score,
        )

        with get_db_session() as db:
            previous_xp_total = int(
                db.query(func.coalesce(func.sum(XpEvent.xp_amount), 0))
                .filter(XpEvent.user_id == uid)
                .scalar()
                or 0
            )

        created, _ = self.data.upsert_xp_event(
            user_id=user_id,
            event_key=f"hatch_module:{mid}",
            event_type="hatch_module",
            source_type="hatch_module",
            source_id=mid,
            xp_amount=xp_amount,
            metadata={
                "module_id": mid,
                "course_id": course_id,
                "difficulty": difficulty or "intermediate",
                "module_score": module_score,
            },
        )

        self.sync_voice_practice_streak(user_id)
        self._recompute_and_persist_level(user_id)
        unlocked = self.evaluate_achievements(user_id)
        if unlocked:
            self._recompute_and_persist_level(user_id)

        with get_db_session() as db:
            final_stats = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
            if not final_stats:
                return {
                    "xp_awarded": xp_amount if created else 0,
                    "level": 1,
                    "xp_total": previous_xp_total + (xp_amount if created else 0),
                    "xp_in_level": 0,
                    "xp_to_next": 100,
                    "achievements_unlocked": unlocked,
                }
            result = {
                "xp_awarded": xp_amount if created else 0,
                "streak_current": int(final_stats.streak_current or 0),
                "level": int(final_stats.level),
                "xp_total": int(final_stats.xp_total),
                "xp_in_level": int(final_stats.xp_in_level),
                "xp_to_next": int(final_stats.xp_to_next),
                "achievements_unlocked": unlocked,
            }

        try:
            from hatch.notifications.rep_inbox import maybe_notify_gamification_side_effects

            from app.models.profiles import Profile

            with get_db_session() as db:
                rep = db.query(Profile).filter(Profile.id == uid).first()
                if rep:
                    maybe_notify_gamification_side_effects(
                        db,
                        rep_profile=rep,
                        previous_xp_total=previous_xp_total,
                        new_xp_total=int(result["xp_total"]),
                        streak_count=int(result.get("streak_current") or 0),
                        achievements_unlocked=unlocked,
                        batch_key=f"hatch_module:{mid}",
                    )
                    db.commit()
        except Exception:
            logger.exception("Hatch module gamification notifications failed user=%s", user_id)

        return result

    def evaluate_achievements(self, user_id: str) -> List[str]:
        """
        Updates achievement progress and unlocks new achievements.
        Returns list of achievement codes unlocked in this evaluation pass.
        """
        self.sync_voice_practice_streak(user_id)
        # Ensure definitions exist
        self.data.ensure_default_achievements()

        training_stats = self.data.get_training_stats(user_id)

        # Query everything within a single session to avoid DetachedInstanceError
        with get_db_session() as db:
            from sqlalchemy import func

            from app.models import UserGamification, XpEvent

            uid = coerce_user_uuid(user_id)
            stats = _gamification_row(db, uid)

            # Access stats attributes while still in session
            current_streak = int(stats.streak_current or 0)

            # Get login count
            login_count = (
                db.query(func.count(XpEvent.id))
                .filter(XpEvent.user_id == uid, XpEvent.event_type == "login")
                .scalar()
            ) or 0

            hatch_modules_completed = (
                db.query(func.count(XpEvent.id))
                .filter(XpEvent.user_id == uid, XpEvent.event_type == "hatch_module")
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
            elif crit_type == "hatch_modules":
                progress = (
                    min(hatch_modules_completed, threshold)
                    if threshold
                    else hatch_modules_completed
                )
                unlock = (
                    hatch_modules_completed >= threshold
                    if threshold
                    else hatch_modules_completed > 0
                )
            elif crit_type == "best_score_at_least":
                progress = min(best_score, threshold) if threshold else best_score
                max_progress = threshold if threshold else 100
                unlock = best_score >= threshold if threshold else best_score > 0
            else:
                continue

            self.data.upsert_user_achievement_progress(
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
