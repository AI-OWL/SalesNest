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
from app.features.hatch_learning.data import HatchLearningData
from app.features.team.org_rep_roster import list_invited_accepted_rep_ids
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.profiles import Profile

from .schemas import (
    HatchFlashCoachingPoint,
    HatchFlashLearningResponse,
    HatchLeaderboardRowResponse,
)

logger = logging.getLogger(__name__)

MAX_CONTEXT_CHARS = 14_000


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


def _cohort_context(
    enrollment: HatchEnrollment, progress_rows: List[HatchModuleProgress]
) -> Dict[str, Any]:
    modules_done = sum(1 for p in progress_rows if p.status == "completed")
    blocks = sum(_blocks_done(p.content_blocks_completed) for p in progress_rows)
    quiz_avg, quiz_pts = _quiz_avg_and_points(progress_rows)
    xp = 100 * modules_done + quiz_pts
    streak = _longest_streak(_enrollment_activity_dates_from_progress(progress_rows))
    days = _days_since_enrollment(enrollment.enrolled_at)
    speed = blocks / days
    return {
        "modules_completed": modules_done,
        "blocks_completed": blocks,
        "quiz_avg_score": round(quiz_avg, 1) if quiz_avg else 0.0,
        "hatch_xp": xp,
        "streak_days": streak,
        "blocks_per_day": round(speed, 2),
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


def _resolve_viewer_leaderboard_enrollment(
    db: Session, data: HatchLearningData, user_id: str
) -> Optional[HatchEnrollment]:
    """
    Enrollment used for Hatch leaderboard cohort (org + course).

    Prefer a published course among *all* active enrollments (not only the primary
    row — primary can sit on an archived course after republish). Then any published
    enrollment (including graduated). Finally fall back to the primary active
    enrollment so practice cohorts still rank when the course was archived.
    """
    actives = data.list_active_enrollments(user_id)
    for enr in actives:
        if enr.course and enr.course.status == "published":
            return enr

    published = (
        db.query(HatchEnrollment)
        .join(HatchCourse, HatchCourse.id == HatchEnrollment.course_id)
        .filter(
            HatchEnrollment.user_id == user_id,
            HatchEnrollment.status.in_(["in_progress", "enrolled", "completed", "graduated"]),
            HatchCourse.status == "published",
        )
        .options(joinedload(HatchEnrollment.course))
        .order_by(HatchEnrollment.updated_at.desc(), HatchEnrollment.created_at.desc())
        .first()
    )
    if published:
        return published

    return actives[0] if actives else None


# Back-compat alias for coaching nudge / older imports.
resolve_viewer_dashboard_enrollment = _resolve_viewer_leaderboard_enrollment


def build_hatch_leaderboard(
    user_id: str,
) -> Optional[Tuple[List[HatchLeaderboardRowResponse], int]]:
    """
    Returns (rows sorted by rank, total_modules) for the viewer's org + course cohort.
    """
    with get_db_session() as db:
        data = HatchLearningData(db)
        viewer_enr = _resolve_viewer_leaderboard_enrollment(db, data, user_id)
        if not viewer_enr:
            return None
        course = viewer_enr.course
        if not course:
            return None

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
                HatchEnrollment.status.in_(["enrolled", "in_progress", "completed", "graduated"]),
            )
            .all()
        )

        if not enrollments:
            return ([], int(total_modules))

        roster_ids = list_invited_accepted_rep_ids(db, org_id)
        enrollments = [e for e in enrollments if e.user_id in roster_ids]

        if not enrollments:
            return ([], int(total_modules))

        e_ids = [e.id for e in enrollments]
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

        raw_rows: List[Dict[str, Any]] = []
        for enr in enrollments:
            rows = by_enrollment.get(enr.id, [])
            modules_completed = sum(1 for p in rows if p.status == "completed")
            blocks_completed = sum(_blocks_done(p.content_blocks_completed) for p in rows)
            quiz_avg, quiz_pts = _quiz_avg_and_points(rows)
            hatch_xp = 100 * modules_completed + quiz_pts
            streak = _longest_streak(_enrollment_activity_dates(db, enr.id))
            days_enr = _days_since_enrollment(enr.enrolled_at)
            raw_rows.append(
                {
                    "user_id": str(enr.user_id),
                    "name": _profile_name(db, enr.user_id),
                    "modules_completed": modules_completed,
                    "quiz_avg_score": round(quiz_avg, 1) if quiz_avg else 0.0,
                    "hatch_xp": hatch_xp,
                    "blocks_completed": blocks_completed,
                    "streak": streak,
                    "total_modules": int(total_modules),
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
                    days_since_enrollment=int(r["days_since_enrollment"]),
                )
            )
        return (out, int(total_modules))


def build_practice_leaderboard_rows(
    user_id: str,
    *,
    limit: int = 100,
) -> List[HatchLeaderboardRowResponse]:
    """
    Practice XP rankings (same source as History scores + XP notifications).

    Used when the viewer has no Hatch course cohort so Learn leaderboard still
    reflects real training progress instead of an empty/enrollment-gated board.
    """
    from app.features.gamification.data import GamificationData

    with get_db_session() as db:
        try:
            uid = UUID(str(user_id).strip())
        except ValueError:
            return []
        profile = db.query(Profile).filter(Profile.id == uid).first()
        org_id = str(profile.organization_id) if profile and profile.organization_id else None

    data = GamificationData()
    if org_id:
        raw = data.list_team_leaderboard(org_id, limit=limit)
    else:
        raw = data.list_leaderboard(limit=limit)

    out: List[HatchLeaderboardRowResponse] = []
    for i, r in enumerate(raw, start=1):
        sessions = int(r.get("total_sessions") or 0)
        avg = float(r.get("average_score") or 0)
        out.append(
            HatchLeaderboardRowResponse(
                user_id=str(r["user_id"]),
                name=str(r.get("name") or "Unknown"),
                rank=i,
                modules_completed=sessions,
                quiz_avg_score=avg,
                hatch_xp=int(r.get("xp_total") or 0),
                blocks_completed=sessions,
                streak=int(r.get("streak_current") or 0),
                change=0,
                total_modules=max(sessions, 1),
                days_since_enrollment=1,
                board_kind="practice",
            )
        )
    return out


def assert_peer_in_cohort(viewer_id: str, target_user_id: str) -> Optional[str]:
    """Returns error message if invalid, else None."""
    if str(viewer_id).strip() == str(target_user_id).strip():
        return "Select another teammate to compare"
    with get_db_session() as db:
        data = HatchLearningData(db)
        v_enr = _resolve_viewer_leaderboard_enrollment(db, data, viewer_id)
        if not v_enr or not v_enr.course:
            return "No active Hatch enrollment for leaderboard cohort"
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
                HatchEnrollment.status.in_(["enrolled", "in_progress", "completed", "graduated"]),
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
                HatchEnrollment.status.in_(["enrolled", "in_progress", "completed", "graduated"]),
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
        if lb:
            rank_rows, _ = lb
            for row in rank_rows:
                if row.user_id == str(t_uid):
                    target_rank = row.rank
                    break

        return {
            "viewer_name": _profile_name(db, UUID(viewer_id)),
            "target_name": _profile_name(db, t_uid),
            "viewer": _cohort_context(v_enr, v_prog),
            "target": _cohort_context(target_enr, t_prog),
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
        enr = data.get_active_enrollment(user_id)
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
