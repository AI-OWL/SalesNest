"""Team Results analytics — team-level score/volume trend plus per-rep readiness and skills.

Backs the manager-facing "Team Results" page (Phase 1): is the team getting better, which
rep needs attention and why, which skill is weak. Scoped to the org team roster
(org_rep_roster.list_invited_accepted_rep_ids) — the same "my team" definition the
Team Calls page uses — not "any rep in org".

Only three per-skill scores are ever real: tonality, pacing, objection handling
(session_scores columns). Do not add a fourth skill here without a backing column.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional
from uuid import UUID

from sqlalchemy import Date, case, cast, func

from app.database import get_db_session
from app.models.hatch_enrollments import HatchEnrollment
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .admin_analytics_schemas import (
    RepCourseRowResponse,
    TeamResultsPersonRow,
    TeamResultsSkillCell,
    TeamResultsSkillRow,
    TeamResultsSkillsResponse,
    TeamResultsTrendPoint,
    TeamResultsTrendResponse,
)
from .analytics_range import AnalyticsWindow


def _mode_expr():
    # metadata.mode is only set on uploaded (real) calls; everything else is practice.
    return func.coalesce(TrainingSession.session_metadata["mode"].astext, "practice")


def get_team_results_trend(
    rep_ids: set[UUID],
    window: AnalyticsWindow,
) -> TeamResultsTrendResponse:
    if not rep_ids:
        return TeamResultsTrendResponse()

    score = SessionScore.overall_score
    day_col = cast(TrainingSession.started_at, Date)

    with get_db_session() as db:
        base = (
            db.query(TrainingSession)
            .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                TrainingSession.user_id.in_(rep_ids),
                TrainingSession.status == "completed",
            )
        )

        current_rows = (
            base.filter(
                TrainingSession.started_at >= window.start_dt,
                TrainingSession.started_at <= window.end_dt,
            )
            .with_entities(day_col.label("day"), func.avg(score), func.count(TrainingSession.id))
            .group_by(day_col)
            .order_by(day_col)
            .all()
        )

        current_totals = (
            base.filter(
                TrainingSession.started_at >= window.start_dt,
                TrainingSession.started_at <= window.end_dt,
            )
            .with_entities(func.avg(score), func.count(TrainingSession.id))
            .one()
        )

        prior_totals = (
            base.filter(
                TrainingSession.started_at >= window.prior_start_dt,
                TrainingSession.started_at < window.start_dt,
            )
            .with_entities(func.avg(score), func.count(TrainingSession.id))
            .one()
        )

    series = [
        TeamResultsTrendPoint(
            date=day.isoformat() if hasattr(day, "isoformat") else str(day),
            avg_score=round(float(avg), 1) if avg is not None else None,
            call_count=int(cnt or 0),
        )
        for day, avg, cnt in current_rows
    ]

    current_avg, current_count = current_totals
    prior_avg, prior_count = prior_totals
    current_avg_f = round(float(current_avg), 1) if current_avg is not None else None
    prior_avg_f = round(float(prior_avg), 1) if prior_avg is not None else None
    delta = (
        round(current_avg_f - prior_avg_f, 1)
        if current_avg_f is not None and prior_avg_f is not None
        else None
    )

    return TeamResultsTrendResponse(
        current_avg_score=current_avg_f,
        prior_avg_score=prior_avg_f,
        delta=delta,
        current_call_volume=int(current_count or 0),
        prior_call_volume=int(prior_count or 0),
        has_prior_data=bool(prior_count),
        series=series,
    )


def _readiness(status: Optional[str], enrolled_at: Optional[datetime]) -> tuple[str, Optional[str]]:
    """Derive a readiness label/detail from RepCourseRowResponse.status + enrollment date.

    NOTE: there is no ready_to_sell/readiness column in the DB. `status` comes from
    courses_section_analytics.build_rep_course_rows (certified | stuck | not_started |
    on_track); this just relabels it for the manager-facing copy.
    """
    if status == "certified":
        return "Ready to sell", None
    if status == "stuck":
        return "Stuck", "Behind on modules or failing drills"
    if status == "not_started":
        return "Not started", None
    if enrolled_at is not None:
        days = max(0, (date.today() - enrolled_at.date()).days)
        return "In training", f"Day {days}"
    return "In training", None


def get_team_results_people(
    rep_ids: set[UUID],
    window: AnalyticsWindow,
    course_by_user: dict[str, RepCourseRowResponse],
) -> list[TeamResultsPersonRow]:
    if not rep_ids:
        return []

    mode_expr = _mode_expr()
    is_real = case((mode_expr == "uploaded_call", 1), else_=0)
    is_practice = case((mode_expr == "uploaded_call", 0), else_=1)

    with get_db_session() as db:
        # Read into a plain dict while the session is open — the ORM Profile objects
        # themselves get expired once this `with` block exits, and touching their
        # attributes after that raises DetachedInstanceError.
        profile_names = {
            p.id: (p.full_name, p.email)
            for p in db.query(Profile).filter(Profile.id.in_(rep_ids)).all()
        }

        def _window_stats(start_dt: datetime, end_dt: Optional[datetime]) -> dict:
            q = (
                db.query(
                    TrainingSession.user_id,
                    func.avg(SessionScore.overall_score),
                    func.sum(is_practice),
                    func.sum(is_real),
                )
                .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
                .filter(
                    TrainingSession.user_id.in_(rep_ids),
                    TrainingSession.status == "completed",
                    TrainingSession.started_at >= start_dt,
                )
            )
            if end_dt is not None:
                q = q.filter(TrainingSession.started_at <= end_dt)
            return {
                uid: (avg, prac, real)
                for uid, avg, prac, real in q.group_by(TrainingSession.user_id).all()
            }

        from datetime import timedelta as _timedelta

        current = _window_stats(window.start_dt, window.end_dt)
        prior = _window_stats(window.prior_start_dt, window.start_dt - _timedelta(microseconds=1))

        last_rows = (
            db.query(TrainingSession.user_id, func.max(TrainingSession.started_at))
            .filter(TrainingSession.user_id.in_(rep_ids), TrainingSession.status == "completed")
            .group_by(TrainingSession.user_id)
            .all()
        )
        last_practice = dict(last_rows)

        skill_rows = (
            db.query(
                TrainingSession.user_id,
                func.avg(SessionScore.tonality_score),
                func.avg(SessionScore.pacing_score),
                func.avg(SessionScore.objection_handling_score),
            )
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                TrainingSession.user_id.in_(rep_ids),
                TrainingSession.status == "completed",
                TrainingSession.started_at >= window.start_dt,
                TrainingSession.started_at <= window.end_dt,
            )
            .group_by(TrainingSession.user_id)
            .all()
        )
        skills = {uid: (t, p, oh) for uid, t, p, oh in skill_rows}

        enroll_rows = (
            db.query(HatchEnrollment.user_id, func.min(HatchEnrollment.enrolled_at))
            .filter(HatchEnrollment.user_id.in_(rep_ids))
            .group_by(HatchEnrollment.user_id)
            .all()
        )
        enrolled_at = dict(enroll_rows)

    rows: list[TeamResultsPersonRow] = []
    for uid in rep_ids:
        name_row = profile_names.get(uid)
        if name_row is None:
            continue
        full_name, email = name_row
        name = full_name or email or "Rep"

        cur_avg, cur_prac, cur_real = current.get(uid, (None, 0, 0))
        prior_avg, _prior_prac, _prior_real = prior.get(uid, (None, 0, 0))
        cur_avg_f = round(float(cur_avg), 1) if cur_avg is not None else None
        prior_avg_f = round(float(prior_avg), 1) if prior_avg is not None else None
        score_delta = (
            round(cur_avg_f - prior_avg_f, 1)
            if cur_avg_f is not None and prior_avg_f is not None
            else None
        )

        t, p, oh = skills.get(uid, (None, None, None))
        skill_map: dict[str, float] = {}
        if t is not None:
            skill_map["Tonality"] = float(t)
        if p is not None:
            skill_map["Pacing"] = float(p)
        if oh is not None:
            skill_map["Objection handling"] = float(oh)
        weakest_skill = min(skill_map, key=skill_map.get) if skill_map else None
        weakest_score = round(skill_map[weakest_skill], 1) if weakest_skill else None

        course_row = course_by_user.get(str(uid))
        status = course_row.status if course_row else "not_started"
        progress_pct = course_row.progress_pct if course_row else 0
        readiness_label, readiness_detail = _readiness(status, enrolled_at.get(uid))

        last_ts = last_practice.get(uid)

        rows.append(
            TeamResultsPersonRow(
                user_id=str(uid),
                full_name=name,
                avg_score=cur_avg_f,
                score_delta=score_delta,
                practice_call_count=int(cur_prac or 0),
                last_practice_at=last_ts.isoformat() if last_ts else None,
                course_progress_percent=int(progress_pct),
                readiness_label=readiness_label,
                readiness_detail=readiness_detail,
                weakest_skill=weakest_skill,
                weakest_skill_score=weakest_score,
                real_call_count=int(cur_real or 0),
            )
        )

    rows.sort(key=lambda r: (r.avg_score is None, r.avg_score or 0))
    return rows


def get_team_results_skills(
    rep_ids: set[UUID],
    window: AnalyticsWindow,
) -> TeamResultsSkillsResponse:
    if not rep_ids:
        return TeamResultsSkillsResponse()

    with get_db_session() as db:
        rows = (
            db.query(
                Profile.id,
                Profile.full_name,
                func.avg(SessionScore.overall_score),
                func.count(SessionScore.overall_score),
                func.avg(SessionScore.objection_handling_score),
                func.count(SessionScore.objection_handling_score),
                func.avg(SessionScore.tonality_score),
                func.count(SessionScore.tonality_score),
                func.avg(SessionScore.pacing_score),
                func.count(SessionScore.pacing_score),
            )
            .join(TrainingSession, TrainingSession.user_id == Profile.id)
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                Profile.id.in_(rep_ids),
                TrainingSession.status == "completed",
                TrainingSession.started_at >= window.start_dt,
                TrainingSession.started_at <= window.end_dt,
            )
            .group_by(Profile.id, Profile.full_name)
            .all()
        )
        # Plain dict, not live ORM objects — see the comment in get_team_results_people.
        profile_names = {
            p.id: (p.full_name, p.email)
            for p in db.query(Profile).filter(Profile.id.in_(rep_ids)).all()
        }

    def _cell(avg, cnt) -> TeamResultsSkillCell:
        return TeamResultsSkillCell(
            avg_score=round(float(avg), 1) if avg is not None and cnt else None,
            session_count=int(cnt or 0),
        )

    by_user: dict[UUID, TeamResultsSkillRow] = {}
    for uid, name, o_avg, o_cnt, oh_avg, oh_cnt, t_avg, t_cnt, p_avg, p_cnt in rows:
        by_user[uid] = TeamResultsSkillRow(
            user_id=str(uid),
            full_name=(name or "").strip() or "Rep",
            overall=_cell(o_avg, o_cnt),
            objection_handling=_cell(oh_avg, oh_cnt),
            tonality=_cell(t_avg, t_cnt),
            pacing=_cell(p_avg, p_cnt),
        )

    result_rows: list[TeamResultsSkillRow] = []
    for uid in rep_ids:
        if uid in by_user:
            result_rows.append(by_user[uid])
            continue
        name_row = profile_names.get(uid)
        name = (name_row[0] or name_row[1] or "Rep") if name_row else "Rep"
        result_rows.append(TeamResultsSkillRow(user_id=str(uid), full_name=name))

    result_rows.sort(key=lambda r: r.full_name.lower())

    def _avg_cell(attr: str) -> TeamResultsSkillCell:
        vals = [
            getattr(r, attr).avg_score
            for r in result_rows
            if getattr(r, attr).avg_score is not None
        ]
        total_sessions = sum(getattr(r, attr).session_count for r in result_rows)
        return TeamResultsSkillCell(
            avg_score=round(sum(vals) / len(vals), 1) if vals else None,
            session_count=total_sessions,
        )

    team_average = TeamResultsSkillRow(
        user_id="team-average",
        full_name="Team average",
        overall=_avg_cell("overall"),
        objection_handling=_avg_cell("objection_handling"),
        tonality=_avg_cell("tonality"),
        pacing=_avg_cell("pacing"),
    )

    return TeamResultsSkillsResponse(rows=result_rows, team_average=team_average)
