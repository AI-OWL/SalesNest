from __future__ import annotations

import json
import logging
from collections import defaultdict
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database import get_db_session
from app.features.gamification.xp_ledger import coerce_user_uuid, xp_totals_for_users
from app.features.hatch_learning.data import HatchLearningData
from app.features.team.org_rep_roster import list_invited_accepted_rep_ids
from app.models.gamification import UserGamification
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .schemas import (
    HatchFlashCoachingPoint,
    HatchFlashLearningResponse,
    HatchLeaderboardRowResponse,
)

logger = logging.getLogger(__name__)

MAX_CONTEXT_CHARS = 14_000

_LEADERBOARD_ENROLLMENT_STATUSES = ("enrolled", "in_progress", "completed", "graduated")
_STATUS_RANK = {
    "in_progress": 0,
    "enrolled": 1,
    "completed": 2,
    "graduated": 3,
}


def _profile_name(db: Session, user_id: UUID) -> str:
    p = db.query(Profile).filter(Profile.id == user_id).first()
    if not p:
        return "Unknown"
    if p.full_name and str(p.full_name).strip():
        return str(p.full_name).strip()
    if p.email:
        return p.email.split("@")[0]
    return "Unknown"


def _blocks_done(raw: Any) -> int:
    if isinstance(raw, list):
        return len(raw)
    return 0


def _enrollment_activity_dates(db: Session, enrollment_id: UUID) -> List[date]:
    prog_ids = [
        r[0]
        for r in db.query(HatchModuleProgress.id)
        .filter(HatchModuleProgress.enrollment_id == enrollment_id)
        .all()
    ]
    if not prog_ids:
        return []
    dates: List[date] = []
    for (dt,) in (
        db.query(HatchQuizAttempt.created_at)
        .filter(HatchQuizAttempt.module_progress_id.in_(prog_ids))
        .all()
    ):
        if dt:
            dates.append(dt.astimezone(timezone.utc).date())
    for (dt,) in (
        db.query(HatchCallAttempt.created_at)
        .filter(HatchCallAttempt.module_progress_id.in_(prog_ids))
        .all()
    ):
        if dt:
            dates.append(dt.astimezone(timezone.utc).date())
    return dates


def _longest_streak(dates: List[date]) -> int:
    uniq = sorted(set(dates))
    if not uniq:
        return 0
    best = 1
    cur = 1
    for i in range(1, len(uniq)):
        if (uniq[i] - uniq[i - 1]).days == 1:
            cur += 1
            best = max(best, cur)
        else:
            cur = 1
    return best


def _days_since_enrollment(enrolled_at: Optional[datetime]) -> int:
    if not enrolled_at:
        return 1
    enr_d = enrolled_at.astimezone(timezone.utc).date()
    today = datetime.now(timezone.utc).date()
    return max(1, (today - enr_d).days + 1)


def _quiz_avg_and_points(progress_rows: List[HatchModuleProgress]) -> Tuple[float, int]:
    """Average quiz score (0-100) across attempts + module assessment; quiz 'points' sum for XP."""
    attempt_scores: List[float] = []
    module_best: List[float] = []
    for p in progress_rows:
        mod_scores: List[float] = []
        for a in p.quiz_attempts or []:
            if a.score is not None:
                mod_scores.append(float(a.score))
                attempt_scores.append(float(a.score))
        if p.assessment_quiz_score is not None:
            mod_scores.append(float(p.assessment_quiz_score))
        if mod_scores:
            module_best.append(max(mod_scores))
    avg = 0.0
    if attempt_scores:
        avg = sum(attempt_scores) / len(attempt_scores)
    elif module_best:
        avg = sum(module_best) / len(module_best)
    quiz_points = int(round(sum(module_best))) if module_best else 0
    return avg, quiz_points


def _course_status(enrollment: HatchEnrollment) -> str:
    course = getattr(enrollment, "course", None)
    return str(getattr(course, "status", "") or "").strip().lower()


def _is_archived_enrollment(enrollment: HatchEnrollment) -> bool:
    return _course_status(enrollment) == "archived"


def pick_leaderboard_enrollment(
    enrollments: List[HatchEnrollment],
) -> Optional[HatchEnrollment]:
    """Pick the cohort enrollment for a learner.

    Assigned draft courses are first-class (library assign does not require publish).
    Prefer live (non-archived) rows, then in_progress, then published when tied.
    """
    if not enrollments:
        return None
    live = [e for e in enrollments if not _is_archived_enrollment(e)]
    pool = live or list(enrollments)

    def sort_key(enr: HatchEnrollment) -> Tuple[int, int, float]:
        status_rank = _STATUS_RANK.get(str(enr.status or ""), 9)
        published_rank = 0 if _course_status(enr) == "published" else 1
        updated = enr.updated_at or enr.created_at or datetime.min.replace(tzinfo=timezone.utc)
        if updated.tzinfo is None:
            updated = updated.replace(tzinfo=timezone.utc)
        return (status_rank, published_rank, -updated.timestamp())

    return sorted(pool, key=sort_key)[0]


def _module_completion_pct(modules_completed: int, total_modules: int) -> int:
    total = int(total_modules or 0)
    done = int(modules_completed or 0)
    if total <= 0:
        return 0
    return int(round(min(100, max(0, 100 * done / total))))


def _leaderboard_stats_from_row(row: HatchLeaderboardRowResponse) -> Dict[str, Any]:
    total = int(row.total_modules or 0)
    done = int(row.modules_completed or 0)
    return {
        "rank": int(row.rank),
        "modules_completed": done,
        "total_modules": total,
        "module_completion_pct": _module_completion_pct(done, total),
        "quiz_avg_score": float(row.quiz_avg_score or 0.0),
        "hatch_xp": int(row.hatch_xp or 0),
        "blocks_completed": int(row.blocks_completed or 0),
        "streak": int(row.streak or 0),
        "scored_sessions": int(row.scored_sessions or 0),
    }


def _cohort_context(
    enrollment: HatchEnrollment,
    progress_rows: List[HatchModuleProgress],
    *,
    xp_total: int = 0,
    streak_days: int = 0,
    training_avg: float = 0.0,
    total_modules: int = 0,
    scored_sessions: int = 0,
) -> Dict[str, Any]:
    modules_done = sum(1 for p in progress_rows if p.status == "completed")
    blocks = sum(_blocks_done(p.content_blocks_completed) for p in progress_rows)
    quiz_avg, quiz_pts = _quiz_avg_and_points(progress_rows)
    course_xp = 100 * modules_done + quiz_pts
    readiness = float(training_avg) if training_avg else float(quiz_avg or 0.0)
    streak = int(streak_days) or _longest_streak(
        _enrollment_activity_dates_from_progress(progress_rows)
    )
    days = _days_since_enrollment(enrollment.enrolled_at)
    speed = blocks / days
    total = int(total_modules or 0)
    return {
        "modules_completed": modules_done,
        "total_modules": total,
        "module_completion_pct": _module_completion_pct(modules_done, total),
        "blocks_completed": blocks,
        "quiz_avg_score": round(readiness, 1) if readiness else 0.0,
        "hatch_xp": max(int(xp_total or 0), course_xp),
        "streak_days": streak,
        "blocks_per_day": round(speed, 2),
        "scored_sessions": int(scored_sessions or 0),
        "enrollment_status": enrollment.status,
    }


def _enrollment_activity_dates_from_progress(
    progress_rows: List[HatchModuleProgress],
) -> List[date]:
    dates: List[date] = []
    for p in progress_rows:
        for a in p.quiz_attempts or []:
            if a.created_at:
                dates.append(a.created_at.astimezone(timezone.utc).date())
        for c in p.call_attempts or []:
            if c.created_at:
                dates.append(c.created_at.astimezone(timezone.utc).date())
    return dates


def _list_viewer_enrollments(db: Session, user_id: str) -> List[HatchEnrollment]:
    try:
        uid = coerce_user_uuid(user_id)
    except ValueError:
        return []
    return (
        db.query(HatchEnrollment)
        .join(HatchCourse, HatchCourse.id == HatchEnrollment.course_id)
        .filter(
            HatchEnrollment.user_id == uid,
            HatchEnrollment.status.in_(list(_LEADERBOARD_ENROLLMENT_STATUSES)),
        )
        .options(joinedload(HatchEnrollment.course))
        .all()
    )


def _resolve_viewer_leaderboard_enrollment(
    db: Session, data: HatchLearningData, user_id: str
) -> Optional[HatchEnrollment]:
    """
    Enrollment used for Hatch leaderboard cohort (org + assigned course).

    Library assign is valid for draft *and* published courses. Requiring
    ``published`` hid the cohort (and XP) for the majority of assigned learners.
    """
    del data  # kept for call-site compatibility
    return pick_leaderboard_enrollment(_list_viewer_enrollments(db, user_id))


def resolve_viewer_dashboard_enrollment(
    db: Session, data: HatchLearningData, user_id: str
) -> Optional[HatchEnrollment]:
    """Same cohort enrollment as the Hatch leaderboard (draft or published)."""
    return _resolve_viewer_leaderboard_enrollment(db, data, user_id)


def _training_avg_by_user(db: Session, user_ids: List[UUID]) -> Dict[UUID, float]:
    if not user_ids:
        return {}
    rows = (
        db.query(TrainingSession.user_id, func.avg(SessionScore.overall_score))
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.status != "abandoned",
            SessionScore.overall_score.isnot(None),
        )
        .group_by(TrainingSession.user_id)
        .all()
    )
    out: Dict[UUID, float] = {}
    for uid, avg in rows:
        if avg is None:
            continue
        try:
            out[coerce_user_uuid(uid)] = float(avg)
        except ValueError:
            continue
    return out


def _gamification_by_user(db: Session, user_ids: List[UUID]) -> Dict[UUID, Tuple[int, int]]:
    """Canonical XP + streak, keyed by UUID so enrollment lookups cannot miss."""
    uids: List[UUID] = []
    seen = set()
    for raw in user_ids:
        try:
            uid = coerce_user_uuid(raw)
        except ValueError:
            continue
        if uid in seen:
            continue
        seen.add(uid)
        uids.append(uid)
    if not uids:
        return {}
    xp_map = xp_totals_for_users(db, uids)
    rows = (
        db.query(UserGamification.user_id, UserGamification.streak_current)
        .filter(UserGamification.user_id.in_(uids))
        .all()
    )
    streaks = {coerce_user_uuid(uid): int(streak or 0) for uid, streak in rows}
    return {uid: (xp_map.get(uid, 0), streaks.get(uid, 0)) for uid in uids}


def _scored_training_stats_by_user(
    db: Session, user_ids: List[UUID]
) -> Dict[UUID, Tuple[int, float]]:
    """Scored practice sessions — does not require status=completed."""
    if not user_ids:
        return {}
    rows = (
        db.query(
            TrainingSession.user_id,
            func.count(SessionScore.id),
            func.avg(SessionScore.overall_score),
        )
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.status != "abandoned",
            SessionScore.overall_score.isnot(None),
        )
        .group_by(TrainingSession.user_id)
        .all()
    )
    out: Dict[UUID, Tuple[int, float]] = {}
    for uid, count, avg in rows:
        try:
            key = coerce_user_uuid(uid)
        except ValueError:
            continue
        out[key] = (int(count or 0), float(avg or 0.0))
    return out


def _rows_from_practice_users(
    db: Session, user_ids: List[UUID], *, total_modules: int = 0
) -> Tuple[List[HatchLeaderboardRowResponse], int]:
    stats = _scored_training_stats_by_user(db, user_ids)
    gamification = _gamification_by_user(db, user_ids)
    raw_rows: List[Dict[str, Any]] = []
    for uid in user_ids:
        key = coerce_user_uuid(uid)
        count, avg = stats.get(key, (0, 0.0))
        xp_total, streak = gamification.get(key, (0, 0))
        raw_rows.append(
            {
                "user_id": str(key),
                "name": _profile_name(db, key),
                "modules_completed": 0,
                "quiz_avg_score": round(float(avg), 1) if avg else 0.0,
                "hatch_xp": int(xp_total or 0),
                "blocks_completed": 0,
                "streak": int(streak or 0),
                "total_modules": int(total_modules or 0),
                "scored_sessions": count,
                "days_since_enrollment": 1,
            }
        )
    raw_rows.sort(key=lambda r: (-r["hatch_xp"], r["name"]))
    out: List[HatchLeaderboardRowResponse] = []
    for i, r in enumerate(raw_rows, start=1):
        out.append(
            HatchLeaderboardRowResponse(
                user_id=r["user_id"],
                name=r["name"],
                rank=i,
                modules_completed=r["modules_completed"],
                quiz_avg_score=float(r["quiz_avg_score"]),
                hatch_xp=int(r["hatch_xp"]),
                blocks_completed=r["blocks_completed"],
                streak=r["streak"],
                change=0,
                total_modules=int(r["total_modules"]),
                scored_sessions=int(r.get("scored_sessions") or 0),
                days_since_enrollment=int(r["days_since_enrollment"]),
            )
        )
    return (out, max(int(total_modules or 0), 1))


def _practice_leaderboard_for_viewer(
    db: Session, user_id: str
) -> Tuple[List[HatchLeaderboardRowResponse], int]:
    """Rank org reps (or just the viewer) by practice XP when Hatch enrollment is missing."""
    try:
        viewer_uid = coerce_user_uuid(user_id)
    except ValueError:
        return ([], 0)
    viewer = db.query(Profile).filter(Profile.id == viewer_uid).first()
    user_ids: List[UUID] = [viewer_uid]
    if viewer and viewer.organization_id:
        roster = list_invited_accepted_rep_ids(db, viewer.organization_id)
        if roster:
            user_ids = list(roster)
        else:
            from app.features.auth.role_model import LEGACY_REP_ROLES

            rows = (
                db.query(Profile.id)
                .filter(
                    Profile.organization_id == viewer.organization_id,
                    func.lower(Profile.role).in_(list(LEGACY_REP_ROLES)),
                )
                .all()
            )
            user_ids = [r[0] for r in rows]
        if viewer_uid not in user_ids:
            user_ids.append(viewer_uid)
    return _rows_from_practice_users(db, user_ids)


def build_hatch_leaderboard(
    user_id: str,
) -> Tuple[List[HatchLeaderboardRowResponse], int]:
    """
    Returns (rows sorted by rank, total_modules) for the viewer's org + assigned course cohort.

    Draft assigned courses count. XP/readiness/streak come from the same ledgers as
    History and Notifications (training scores + gamification), not only Hatch quizzes.
    Learners without a Hatch enrollment still rank on scored practice.
    """
    try:
        return _build_hatch_leaderboard_inner(user_id)
    except Exception:
        logger.exception(
            "hatch leaderboard failed user=%s; falling back to practice ranks", user_id
        )
        with get_db_session() as db:
            return _practice_leaderboard_for_viewer(db, user_id)


def _build_hatch_leaderboard_inner(
    user_id: str,
) -> Tuple[List[HatchLeaderboardRowResponse], int]:
    with get_db_session() as db:
        data = HatchLearningData(db)
        viewer_enr = _resolve_viewer_leaderboard_enrollment(db, data, user_id)
        if not viewer_enr or not viewer_enr.course:
            return _practice_leaderboard_for_viewer(db, user_id)
        course = viewer_enr.course
        if not course:
            return _practice_leaderboard_for_viewer(db, user_id)

        org_id = viewer_enr.organization_id
        course_id = viewer_enr.course_id

        total_modules = (
            db.query(func.count(HatchModule.id)).filter(HatchModule.course_id == course_id).scalar()
            or 0
        )

        enrollments = (
            db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.organization_id == org_id,
                HatchEnrollment.course_id == course_id,
                HatchEnrollment.status.in_(list(_LEADERBOARD_ENROLLMENT_STATUSES)),
            )
            .all()
        )

        if not enrollments:
            return _practice_leaderboard_for_viewer(db, user_id)

        roster_ids = list_invited_accepted_rep_ids(db, org_id)
        viewer_uid = coerce_user_uuid(user_id)
        if roster_ids:
            kept = [e for e in enrollments if e.user_id in roster_ids]
            if not kept:
                kept = [e for e in enrollments if e.user_id == viewer_uid]
            enrollments = kept
        if not enrollments:
            return _practice_leaderboard_for_viewer(db, user_id)

        e_ids = [e.id for e in enrollments]
        user_ids = [e.user_id for e in enrollments]
        all_progress = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(e_ids))
            .options(
                joinedload(HatchModuleProgress.quiz_attempts),
                joinedload(HatchModuleProgress.call_attempts),
            )
            .all()
        )
        by_enrollment: Dict[UUID, List[HatchModuleProgress]] = defaultdict(list)
        for p in all_progress:
            by_enrollment[p.enrollment_id].append(p)

        training_avg = _training_avg_by_user(db, user_ids)
        scored_stats = _scored_training_stats_by_user(db, user_ids)
        gamification = _gamification_by_user(db, user_ids)

        raw_rows: List[Dict[str, Any]] = []
        for enr in enrollments:
            rows = by_enrollment.get(enr.id, [])
            modules_completed = sum(1 for p in rows if p.status == "completed")
            blocks_completed = sum(_blocks_done(p.content_blocks_completed) for p in rows)
            quiz_avg, quiz_pts = _quiz_avg_and_points(rows)
            uid_key = coerce_user_uuid(enr.user_id)
            scored_count, scored_avg = scored_stats.get(uid_key, (0, 0.0))
            readiness = (
                training_avg.get(enr.user_id) or training_avg.get(uid_key) or scored_avg or quiz_avg
            )
            xp_total, streak_current = gamification.get(uid_key, (0, 0))
            course_xp = 100 * modules_completed + quiz_pts
            hatch_xp = max(xp_total, course_xp)
            streak = streak_current or _longest_streak(_enrollment_activity_dates(db, enr.id))
            days_enr = _days_since_enrollment(enr.enrolled_at)
            raw_rows.append(
                {
                    "user_id": str(enr.user_id),
                    "name": _profile_name(db, enr.user_id),
                    "modules_completed": modules_completed,
                    "quiz_avg_score": round(float(readiness), 1) if readiness else 0.0,
                    "hatch_xp": hatch_xp,
                    "blocks_completed": blocks_completed,
                    "streak": streak,
                    "total_modules": int(total_modules),
                    "scored_sessions": scored_count,
                    "days_since_enrollment": days_enr,
                }
            )

        raw_rows.sort(key=lambda r: (-r["hatch_xp"], r["name"]))
        out: List[HatchLeaderboardRowResponse] = []
        for i, r in enumerate(raw_rows, start=1):
            out.append(
                HatchLeaderboardRowResponse(
                    user_id=r["user_id"],
                    name=r["name"],
                    rank=i,
                    modules_completed=r["modules_completed"],
                    quiz_avg_score=float(r["quiz_avg_score"]),
                    hatch_xp=int(r["hatch_xp"]),
                    blocks_completed=r["blocks_completed"],
                    streak=r["streak"],
                    change=0,
                    total_modules=int(total_modules),
                    scored_sessions=int(r.get("scored_sessions") or 0),
                    days_since_enrollment=int(r["days_since_enrollment"]),
                )
            )
        return (out, int(total_modules))


def build_org_hatch_leaderboard(
    organization_id: UUID,
    course_id: Optional[UUID] = None,
) -> Tuple[List[HatchLeaderboardRowResponse], int]:
    """
    Admin analytics leaderboard — same row shape as GET /api/hatch/leaderboard.

    TODO(query-cost): enrollments + module_progress + quiz/call joinedloads + XP ledger
    for every enrolled rep in the org (or one course). Fine for typical org size;
    add a daily rollup before tens of thousands of enrollments.
    """
    with get_db_session() as db:
        q = db.query(HatchEnrollment).filter(
            HatchEnrollment.organization_id == organization_id,
            HatchEnrollment.status.in_(list(_LEADERBOARD_ENROLLMENT_STATUSES)),
        )
        if course_id is not None:
            q = q.filter(HatchEnrollment.course_id == course_id)
        enrollments = q.all()
        roster_ids = list_invited_accepted_rep_ids(db, organization_id)
        enrollments = [e for e in enrollments if e.user_id in roster_ids]
        if not enrollments:
            return ([], 0)

        # One enrollment per user — prefer the same ranking as pick_leaderboard_enrollment.
        by_user: Dict[UUID, HatchEnrollment] = {}
        for enr in enrollments:
            prev = by_user.get(enr.user_id)
            if prev is None or pick_leaderboard_enrollment([enr, prev]) is enr:
                by_user[enr.user_id] = enr
        enrollments = list(by_user.values())

        course_ids = list({e.course_id for e in enrollments if e.course_id})
        total_modules = 0
        if course_ids:
            total_modules = (
                db.query(func.count(HatchModule.id))
                .filter(HatchModule.course_id.in_(course_ids))
                .scalar()
                or 0
            )
            if course_id is not None:
                total_modules = (
                    db.query(func.count(HatchModule.id))
                    .filter(HatchModule.course_id == course_id)
                    .scalar()
                    or 0
                )

        e_ids = [e.id for e in enrollments]
        user_ids = [e.user_id for e in enrollments]
        all_progress = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(e_ids))
            .options(
                joinedload(HatchModuleProgress.quiz_attempts),
                joinedload(HatchModuleProgress.call_attempts),
            )
            .all()
        )
        by_enrollment: Dict[UUID, List[HatchModuleProgress]] = defaultdict(list)
        for p in all_progress:
            by_enrollment[p.enrollment_id].append(p)

        training_avg = _training_avg_by_user(db, user_ids)
        scored_stats = _scored_training_stats_by_user(db, user_ids)
        gamification = _gamification_by_user(db, user_ids)

        raw_rows: List[Dict[str, Any]] = []
        for enr in enrollments:
            rows = by_enrollment.get(enr.id, [])
            modules_completed = sum(1 for p in rows if p.status == "completed")
            blocks_completed = sum(_blocks_done(p.content_blocks_completed) for p in rows)
            quiz_avg, quiz_pts = _quiz_avg_and_points(rows)
            uid_key = coerce_user_uuid(enr.user_id)
            scored_count, _ = scored_stats.get(uid_key, (0, 0.0))
            readiness = training_avg.get(enr.user_id) or quiz_avg
            xp_total, streak_current = gamification.get(uid_key, (0, 0))
            course_xp = 100 * modules_completed + quiz_pts
            hatch_xp = max(xp_total, course_xp)
            streak = streak_current or _longest_streak(_enrollment_activity_dates(db, enr.id))
            days_enr = _days_since_enrollment(enr.enrolled_at)
            raw_rows.append(
                {
                    "user_id": str(enr.user_id),
                    "name": _profile_name(db, enr.user_id),
                    "modules_completed": modules_completed,
                    "quiz_avg_score": round(float(readiness), 1) if readiness else 0.0,
                    "hatch_xp": hatch_xp,
                    "blocks_completed": blocks_completed,
                    "streak": streak,
                    "total_modules": int(total_modules),
                    "scored_sessions": scored_count,
                    "days_since_enrollment": days_enr,
                }
            )

        raw_rows.sort(key=lambda r: (-r["hatch_xp"], r["name"]))
        out: List[HatchLeaderboardRowResponse] = []
        for i, r in enumerate(raw_rows, start=1):
            out.append(
                HatchLeaderboardRowResponse(
                    user_id=r["user_id"],
                    name=r["name"],
                    rank=i,
                    modules_completed=r["modules_completed"],
                    quiz_avg_score=float(r["quiz_avg_score"]),
                    hatch_xp=int(r["hatch_xp"]),
                    blocks_completed=r["blocks_completed"],
                    streak=r["streak"],
                    change=0,
                    total_modules=int(r["total_modules"]),
                    scored_sessions=int(r.get("scored_sessions") or 0),
                    days_since_enrollment=int(r["days_since_enrollment"]),
                )
            )
        return (out, int(total_modules))


def assert_peer_in_cohort(viewer_id: str, target_user_id: str) -> Optional[str]:
    """Returns error message if invalid, else None."""
    if str(viewer_id).strip() == str(target_user_id).strip():
        return "Select another teammate to compare"
    with get_db_session() as db:
        data = HatchLearningData(db)
        v_enr = _resolve_viewer_leaderboard_enrollment(db, data, viewer_id)
        if not v_enr or not v_enr.course:
            return "No Hatch course assigned"
        try:
            tid = UUID(target_user_id.strip())
        except ValueError:
            return "Invalid user id"
        target_enr = (
            db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == tid,
                HatchEnrollment.organization_id == v_enr.organization_id,
                HatchEnrollment.course_id == v_enr.course_id,
                HatchEnrollment.status.in_(list(_LEADERBOARD_ENROLLMENT_STATUSES)),
            )
            .first()
        )
        if not target_enr:
            return "Target is not in your Hatch cohort"
        if target_enr.user_id not in list_invited_accepted_rep_ids(db, v_enr.organization_id):
            return "Target is not on your team roster"
    return None


def build_peer_hatch_context(viewer_id: str, target_user_id: str) -> Optional[Dict[str, Any]]:
    with get_db_session() as db:
        data = HatchLearningData(db)
        v_enr = _resolve_viewer_leaderboard_enrollment(db, data, viewer_id)
        if not v_enr:
            return None
        t_uid = UUID(target_user_id.strip())
        target_enr = (
            db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == t_uid,
                HatchEnrollment.organization_id == v_enr.organization_id,
                HatchEnrollment.course_id == v_enr.course_id,
                HatchEnrollment.status.in_(list(_LEADERBOARD_ENROLLMENT_STATUSES)),
            )
            .first()
        )
        if not target_enr:
            return None

        v_prog = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id == v_enr.id)
            .options(
                joinedload(HatchModuleProgress.quiz_attempts),
                joinedload(HatchModuleProgress.call_attempts),
            )
            .all()
        )
        t_prog = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id == target_enr.id)
            .options(
                joinedload(HatchModuleProgress.quiz_attempts),
                joinedload(HatchModuleProgress.call_attempts),
            )
            .all()
        )

        lb = build_hatch_leaderboard(viewer_id)
        target_rank = None
        rank_rows, _ = lb
        for row in rank_rows:
            if row.user_id == str(t_uid):
                target_rank = row.rank
                break

        stats_ids = [v_enr.user_id, target_enr.user_id]
        training_avg = _training_avg_by_user(db, stats_ids)
        scored_stats = _scored_training_stats_by_user(db, stats_ids)
        gamification = _gamification_by_user(db, stats_ids)
        v_xp, v_streak = gamification.get(coerce_user_uuid(v_enr.user_id), (0, 0))
        t_xp, t_streak = gamification.get(coerce_user_uuid(target_enr.user_id), (0, 0))
        course_total_modules = (
            db.query(func.count(HatchModule.id))
            .filter(HatchModule.course_id == v_enr.course_id)
            .scalar()
            or 0
        )
        v_scored, _ = scored_stats.get(coerce_user_uuid(v_enr.user_id), (0, 0.0))
        t_scored, _ = scored_stats.get(coerce_user_uuid(target_enr.user_id), (0, 0.0))

        return {
            "viewer_name": _profile_name(db, UUID(viewer_id)),
            "target_name": _profile_name(db, t_uid),
            "viewer": _cohort_context(
                v_enr,
                v_prog,
                xp_total=v_xp,
                streak_days=v_streak,
                training_avg=training_avg.get(v_enr.user_id, 0.0),
                total_modules=int(course_total_modules),
                scored_sessions=v_scored,
            ),
            "target": _cohort_context(
                target_enr,
                t_prog,
                xp_total=t_xp,
                streak_days=t_streak,
                training_avg=training_avg.get(target_enr.user_id, 0.0),
                total_modules=int(course_total_modules),
                scored_sessions=t_scored,
            ),
            "target_rank": target_rank,
        }


def _reading_excerpt(content: Any, limit: int = 800) -> str:
    if not isinstance(content, dict):
        return ""
    md = content.get("markdown") or content.get("body") or content.get("text")
    if not isinstance(md, str):
        return ""
    t = md.strip()
    if len(t) > limit:
        return t[: limit - 1] + "…"
    return t


def build_flash_learning_context(user_id: str) -> Optional[str]:
    with get_db_session() as db:
        data = HatchLearningData(db)
        enr = _resolve_viewer_leaderboard_enrollment(db, data, user_id)
        if not enr:
            return None
        modules = data.get_course_modules(enr.course_id)
        parts: List[str] = []
        for m in modules:
            title = m.title or "Module"
            desc = (m.description or "").strip()
            line = f"## {title}\n"
            if desc:
                line += desc[:1200] + ("\n" if len(desc) <= 1200 else "…\n")
            for b in sorted(m.content_blocks or [], key=lambda x: x.order_index):
                if b.block_type != "reading":
                    continue
                ex = _reading_excerpt(b.content, 1200)
                if ex:
                    line += f"- ({b.title or 'Reading'}): {ex}\n"
            parts.append(line)
        ctx = "\n\n".join(parts)
        if len(ctx) > MAX_CONTEXT_CHARS:
            ctx = ctx[: MAX_CONTEXT_CHARS - 1] + "…"
        return ctx or None


async def generate_flash_learning_llm(
    query: str, training_context: str
) -> HatchFlashLearningResponse:
    key = (settings.OPENAI_API_KEY or "").strip()
    fallback = HatchFlashLearningResponse(
        headline="Quick prep from your Hatch curriculum",
        coaching_points=[],
        next_module="Continue your assigned modules for deeper reinforcement.",
    )
    if not key:
        return fallback

    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=key)
        from app.prompts.coach_voice import COACH_VOICE_RULES

        system = (
            "You are a sales manager giving a rep a quick prep note before they go into a live situation. "
            "Given their training content and their immediate situation, give them a concise real-time briefer. "
            "Output valid JSON only with fields: headline (string), coaching_points (array of {module: string, point: string} "
            "with 3-5 items — each point one short actionable sentence in plain language), "
            "next_module (string) naming one module title from the context to strengthen a skill. "
            + COACH_VOICE_RULES
        )
        user_prompt = json.dumps(
            {
                "situation": query,
                "training_excerpt": training_context[:MAX_CONTEXT_CHARS],
            },
            ensure_ascii=False,
        )
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            temperature=0.35,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_prompt},
            ],
        )
        raw = (resp.choices[0].message.content or "").strip()
        data = json.loads(raw)
        points = []
        for item in data.get("coaching_points") or []:
            if isinstance(item, dict):
                mod = str(item.get("module") or "").strip() or "Training"
                pt = str(item.get("point") or "").strip()
                if pt:
                    points.append(HatchFlashCoachingPoint(module=mod, point=pt))
        return HatchFlashLearningResponse(
            headline=str(data.get("headline") or "")[:300],
            coaching_points=points[:8],
            next_module=str(data.get("next_module") or "")[:500],
        )
    except Exception as e:
        logger.warning("flash learning LLM failed: %s", e)
        return fallback
