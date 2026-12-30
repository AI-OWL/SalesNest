"""One workspace member's full profile, whatever their role.

Scores reuse the Overview rules so the profile matches the Team roster.
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, time, timezone
from types import SimpleNamespace
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.call_capture.analysis.coaching_analytics import dimension_scores_from_analysis
from app.features.analytics_v2.metrics import as_utc, mean_or_none
from app.features.analytics_v2.overview_kpis import (
    _PLACEHOLDER_INSIGHT,
    Call,
    Period,
    Rep,
    _coaching,
    _dict,
    _first,
    _list,
    _load_courses,
    _round,
    analyzed_calls_query,
    build_overview_kpis,
    call_flag_reason,
    call_overall,
    is_analyzed,
)
from app.features.analytics_v2.schemas import (
    MemberProfileOut,
    ProfileAchievementOut,
    ProfileAssignmentOut,
    ProfileCourseOut,
    ProfileGoalOut,
    ProfileMetricOut,
    ProfileModuleOut,
    ProfileObjectionOut,
    ProfileSessionOut,
    ProfileTeamOut,
)
from app.features.analytics_v2.scope import AnalyticsScope
from app.features.gamification.engine import (
    trained_dates_for_user,
    voice_practice_streak_from_dates,
)
from app.features.teams.service import TeamsService
from app.models.course_engine import CourseLessonProgress
from app.models.gamification import Achievement, UserAchievement, UserGamification
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.morning_huddle import RoleplayAssignment
from app.models.personas import Persona
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.rep_monthly_goal import RepMonthlyGoal
from app.models.rep_personal_setup import RepPersonalSetup
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.teams import Team, TeamAssignment, TeamMember
from app.models.training_sessions import TrainingSession
from app.models.work_board import WorkBoardItem, WorkBoardItemAssignee

# ponytail: the list carries full feedback, so cap it; page it if one person passes this.
MAX_SESSIONS = 300
_LMS_SCORE = re.compile(r"^lms\.m(\d+)\.(\w+)$")
_CALL_DIMS = {
    "discovery": "Needs Discovery",
    "talk_listen": "Talk and Listen Balance",
    "objection_handling": "Objection Handling",
    "pitch_clarity": "Pitch Clarity",
    "closing": "Closing",
    "filler_words": "Filler Words",
}
_KINDS = {
    "uploaded_call": "uploaded",
    "hatch_module_assessment": "course",
    "hatch_module_practice": "course",
    "lms_module_roleplay": "course",
}
_META = (
    "mode",
    "scenario_id",
    "scenario_title",
    "module_title",
    "title",
    "persona_name",
    "prospect_name",
    "difficulty",
    "course_id",
    "lms_module_index",
)


def _text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _num(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _texts(value: Any, limit: int = 4) -> list[str]:
    return [t for t in map(_text, value if isinstance(value, list) else []) if t][:limit]


def plain_summary(value: Any) -> str:
    """Report cards store a markdown write-up; keep its opening section as plain text."""
    text = re.sub(r"^\s*#+[^\n]*\n", "", _text(value))
    text = re.split(r"\n\s*#+\s", text)[0]
    return re.sub(r"\s+", " ", text.replace("**", "")).strip()


def _moments(value: Any, kind: str) -> list[str]:
    rows = [_dict(m) for m in _list(value)]
    return _texts([m.get("coaching_note") or m.get("label") for m in rows if m.get("type") == kind])


def _objections(value: Any) -> list[ProfileObjectionOut]:
    return [
        ProfileObjectionOut(
            objection=_text(o.get("objection")),
            overcome=o.get("overcome") is True,
            response=_text(o.get("rep_response")),
            better=_text(o.get("better_response")),
        )
        for o in map(_dict, _list(value))
        if _text(o.get("objection"))
    ]


def _metrics(pairs) -> list[ProfileMetricOut]:
    return [
        ProfileMetricOut(label=label, score=_round(_num(score)))
        for label, score in pairs
        if label and _num(score) is not None
    ]


def _is_call(s: ProfileSessionOut) -> bool:
    return s.kind in ("call", "uploaded")


def average_skills(
    current: list[ProfileSessionOut], prior: list[ProfileSessionOut]
) -> list[ProfileMetricOut]:
    """Mean of each skill across sessions, weakest first, with the change from before."""

    def collect(rows):
        out: dict[str, list[int]] = defaultdict(list)
        for s in rows:
            for m in s.metrics:
                out[m.label].append(m.score)
        return out

    before = collect(prior)
    skills = []
    for label, values in collect(current).items():
        score = _round(mean_or_none(values))
        old = _round(mean_or_none(before.get(label, [])))
        skills.append(
            ProfileMetricOut(
                label=label,
                score=score,
                samples=len(values),
                delta=None if old is None else score - old,
            )
        )
    return sorted(skills, key=lambda m: (m.score, m.label))


def score_delta(current: list[ProfileSessionOut], prior: list[ProfileSessionOut]):
    now, old = (
        _round(mean_or_none([s.score for s in rows if s.score is not None]))
        for rows in (current, prior)
    )
    return None if now is None or old is None else now - old


def _practice_session(row) -> ProfileSessionOut:
    meta = {k: _text(getattr(row, k)) for k in _META}
    feedback, growth = _dict(row.feedback), _dict(row.growth)
    card = [_dict(m) for m in _list(row.metrics)]
    if any(m.get("insight") == _PLACEHOLDER_INSIGHT for m in card):
        card = []
    metrics = _metrics((_text(m.get("label")), m.get("score")) for m in card) or _metrics(
        [("Objection Handling", row.objection)]
    )
    headline = _text(row.headline)
    summary = plain_summary(row.summary) or plain_summary(
        _dict(feedback.get("metrics")).get("what_happened")
    )
    if summary and headline and summary.startswith(headline[:60].rstrip(".… ")):
        headline = ""
    persona = _text(row.card_persona) or meta["persona_name"] or meta["prospect_name"]
    persona = persona or _text(row.persona)
    score = _num(row.score if row.score is not None else row.card_score)
    return ProfileSessionOut(
        id=row.id,
        kind=_KINDS.get(meta["mode"], "roleplay"),
        title=meta["scenario_title"]
        or _text(row.card_title)
        or meta["module_title"]
        or meta["title"]
        or (f"Roleplay with {persona}" if persona else "Practice session"),
        persona=None if persona in ("", "AI Persona") else persona,
        difficulty=meta["difficulty"] or _text(row.card_difficulty) or None,
        at=as_utc(row.at),
        duration_seconds=row.duration or row.card_duration or 0,
        score=_round(score),
        headline=headline,
        summary=summary,
        metrics=metrics,
        strengths=_texts(row.strengths) or _moments(row.highlights, "win"),
        improvements=_texts(row.improvements)
        or _texts(growth.get("focus_areas"))
        or _moments(row.highlights, "miss"),
        objections=_objections(_dict(feedback.get("objections")).get("details")),
    )


def _call_session(call: Call) -> ProfileSessionOut:
    coaching, admin = _coaching(call.analysis), _dict(call.analysis.get("admin_coaching"))
    dims = dimension_scores_from_analysis(call.analysis)
    score = call_overall(call.analysis) or mean_or_none(list(dims.values()))
    return ProfileSessionOut(
        id=call.session_id,
        kind="call",
        title=call.client_name or "Captured call",
        at=call.at,
        score=_round(score),
        flag=call_flag_reason(call),
        headline=_text(admin.get("headline")) or _text(coaching.get("headline")),
        summary=_text(admin.get("summary")) or _text(coaching.get("summary")),
        metrics=_metrics((_CALL_DIMS.get(k, k), v) for k, v in dims.items()),
        strengths=_texts(coaching.get("strengths")) or _moments(coaching.get("key_moments"), "win"),
        improvements=_texts(coaching.get("improvements"))
        or _texts(coaching.get("next_steps"))
        or _moments(coaching.get("key_moments"), "miss"),
        objections=_objections(_dict(coaching.get("objection_handling")).get("objections")),
    )


def _gradeable(user_id: UUID):
    """Same sessions the Overview counts."""
    meta = TrainingSession.session_metadata
    return (
        TrainingSession.user_id == user_id,
        TrainingSession.status == "completed",
        func.coalesce(meta["evaluation_status"].astext, "gradeable").notin_(
            ("incomplete", "evaluation_unavailable")
        ),
    )


def _load_teams(db: Session, org_id: UUID, user_id: UUID) -> list[ProfileTeamOut]:
    active = (Team.organization_id == org_id, Team.archived_at.is_(None))
    mine = dict(
        db.query(TeamMember.team_id, TeamMember.joined_team_at)
        .join(Team, Team.id == TeamMember.team_id)
        .filter(*active, TeamMember.user_id == user_id, TeamMember.removed_at.is_(None))
        .all()
    )
    size = (
        db.query(func.count(TeamMember.id))
        .filter(TeamMember.team_id == Team.id, TeamMember.removed_at.is_(None))
        .scalar_subquery()
    )
    rows = (
        db.query(Team.id, Team.name, size)
        .filter(*active, or_(Team.id.in_(list(mine)), Team.created_by == user_id))
        .order_by(Team.name)
    )
    return [
        ProfileTeamOut(
            id=tid, name=name, members=n, joined_at=mine.get(tid), created=tid not in mine
        )
        for tid, name, n in rows
    ]


def _load_courses_detail(
    db: Session, org_id: UUID, user_id: UUID, history: list, now: datetime
) -> list[ProfileCourseOut]:
    # (course, module key) -> {started, score, time}
    detail: dict[tuple[UUID, str], dict] = defaultdict(dict)
    lessons = (
        db.query(
            CourseLessonProgress.course_id,
            CourseLessonProgress.lesson_id,
            CourseLessonProgress.status,
        )
        .filter(
            CourseLessonProgress.organization_id == org_id,
            CourseLessonProgress.user_id == user_id,
            CourseLessonProgress.status != "not_started",
        )
        .all()
    )
    for cid, lesson_id, status in lessons:
        match = _LMS_SCORE.match(lesson_id or "")
        if not match:
            continue
        d = detail[(cid, match.group(1))]
        d["started"] = True
        score = _num(status[1:]) if (status or "").startswith("s") else None
        if score is not None and (match.group(2) == "roleplay" or "score" not in d):
            d["score"] = score
    for h in sorted(history, key=lambda h: h.at):
        if h.mode == "lms_module_roleplay" and h.course_id and h.index:
            try:
                d = detail[(UUID(h.course_id), h.index)]
            except ValueError:
                continue
            d["started"] = True
            if h.score is not None:
                d["score"] = max(h.score, d.get("score", 0))
    for cid, p in (
        db.query(HatchEnrollment.course_id, HatchModuleProgress)
        .join(HatchModuleProgress, HatchModuleProgress.enrollment_id == HatchEnrollment.id)
        .filter(HatchEnrollment.organization_id == org_id, HatchEnrollment.user_id == user_id)
    ):
        extra = _dict(p.module_practice)
        scores = (p.milestone_call_score, p.assessment_quiz_score, extra.get("module_score"))
        detail[(cid, str(p.module_id))] = {
            "started": p.status != "not_started" or bool(p.started_at),
            "score": next((v for v in map(_num, scores) if v is not None), None),
            "time": p.time_spent_seconds or 0,
        }

    started = frozenset((user_id, cid) for cid, _, _ in lessons)
    touched = {(cid, lesson_id) for cid, lesson_id, _ in lessons}
    by_user, _, _ = _load_courses(db, org_id, [user_id], started)
    out = []
    for c in by_user.get(user_id, []):
        modules = []
        for m in c.modules:
            d = detail.get((c.course_id, m.key), {})
            begun = d.get("started") or any((c.course_id, x) in touched for x in m.lessons)
            modules.append(
                ProfileModuleOut(
                    title=m.label or m.title or "Module",
                    status=(
                        "completed" if m.passed_at else "in_progress" if begun else "not_started"
                    ),
                    completed_at=m.passed_at,
                    score=_round(d.get("score")),
                    time_seconds=d.get("time", 0),
                )
            )
        if c.completed_at:
            status = "completed"
        elif c.due_at and c.due_at < now:
            status = "overdue"
        elif not c.assigned_at or any(m.status != "not_started" for m in modules):
            status = "in_progress"
        else:
            status = "not_started"
        out.append(
            ProfileCourseOut(
                id=c.course_id,
                title=c.title or "Training course",
                status=status,
                assigned_at=c.assigned_at,
                due_at=c.due_at,
                completed_at=c.completed_at,
                modules=modules,
            )
        )
    order = ("overdue", "in_progress", "not_started", "completed")
    return sorted(out, key=lambda c: (order.index(c.status), c.title.lower()))


def _load_assignments(
    db: Session,
    org_id: UUID,
    user_id: UUID,
    teams: dict[UUID, str],
    courses: list[ProfileCourseOut],
    history: list,
    period: Period,
    now: datetime,
) -> list[ProfileAssignmentOut]:
    out: list[ProfileAssignmentOut] = []
    seen = {c.id for c in courses}

    def add(id, kind, title, source, done, assigned, due=None, best=None):
        assigned, due = as_utc(assigned), _first(due)
        status = "completed" if done else "overdue" if due and due < now else "open"
        out.append(
            ProfileAssignmentOut(
                id=id,
                kind=kind,
                title=title or "Assignment",
                source=source,
                status=status,
                assigned_at=assigned,
                due_at=due,
                best_score=_round(best),
            )
        )

    def roleplay(id, scenario_id, title, source, assigned, due=None, done=False):
        # A huddle drill repeats daily, so only a run after it was assigned counts.
        since = as_utc(assigned) if source == "Morning huddle" else None
        runs = [
            h
            for h in history
            if h.scenario_id == str(scenario_id) and (since is None or h.at >= since)
        ]
        best = max((h.score for h in runs if h.score is not None), default=None)
        add(id, "roleplay", title, source, done or bool(runs), assigned, due, best)
        seen.add(scenario_id)

    try:
        with db.begin_nested():
            huddle = (
                db.query(RoleplayAssignment, PlaygroundScenario.title)
                .join(PlaygroundScenario, PlaygroundScenario.id == RoleplayAssignment.scenario_id)
                .filter(
                    RoleplayAssignment.rooftop_id == org_id, RoleplayAssignment.rep_id == user_id
                )
                .all()
            )
    except ProgrammingError:  # morning huddle tables not migrated yet
        huddle = []
    for a, title in huddle:
        roleplay(
            a.id,
            a.scenario_id,
            title,
            "Morning huddle",
            a.created_at,
            a.due_date,
            a.status == "completed",
        )
    for a, title in (
        db.query(PlaygroundScenarioAssignment, PlaygroundScenario.title)
        .join(PlaygroundScenario, PlaygroundScenario.id == PlaygroundScenarioAssignment.scenario_id)
        .filter(
            PlaygroundScenarioAssignment.organization_id == org_id,
            PlaygroundScenarioAssignment.user_id == user_id,
            PlaygroundScenario.is_active.is_(True),
        )
    ):
        if a.scenario_id not in seen:
            roleplay(a.id, a.scenario_id, title, "Assigned roleplay", a.created_at)

    if teams:
        service = TeamsService()
        # ponytail: one completion lookup per team assignment; batch if teams collect many.
        for a in (
            db.query(TeamAssignment)
            .filter(TeamAssignment.team_id.in_(list(teams)), TeamAssignment.deleted_at.is_(None))
            .order_by(TeamAssignment.created_at.desc())
            .limit(100)
        ):
            if a.ref_id and a.ref_id in seen:
                continue
            done = service._assignment_complete_for_user(db, a, user_id)
            source = f"{teams[a.team_id]} team"
            if a.assignment_type == "scenario" and a.ref_id:
                roleplay(a.id, a.ref_id, a.title, source, a.created_at, a.due_at, done)
            else:
                kind = a.assignment_type if a.assignment_type in ("course", "module") else "task"
                add(a.id, kind, a.title, source, done, a.created_at, a.due_at)

    shared = db.query(WorkBoardItemAssignee.work_board_item_id).filter(
        WorkBoardItemAssignee.profile_id == user_id
    )
    for item in (
        db.query(WorkBoardItem)
        .filter(
            WorkBoardItem.organization_id == org_id,
            WorkBoardItem.kind.notin_(("course_unassigned", "scenario_unassigned")),
            or_(WorkBoardItem.assignee_id == user_id, WorkBoardItem.id.in_(shared)),
        )
        .order_by(WorkBoardItem.created_at.desc())
        .limit(100)
    ):
        ref = item.source_course_id or item.source_scenario_id
        if ref and ref in seen:
            continue
        due = datetime.combine(item.due_date, time.max, period.tz) if item.due_date else None
        done = item.status == "done"
        if item.source_scenario_id:
            roleplay(
                item.id,
                item.source_scenario_id,
                item.title,
                "Work board",
                item.created_at,
                due,
                done,
            )
        else:
            kind = "course" if item.source_course_id else "task"
            add(item.id, kind, item.title, "Work board", done, item.created_at, due)

    out.sort(key=lambda a: a.assigned_at, reverse=True)
    order = ("overdue", "open", "completed")
    return sorted(out, key=lambda a: order.index(a.status))


def build_member_profile(
    db: Session, scope: AnalyticsScope, user_id: UUID, period: Period
) -> MemberProfileOut:
    """`scope` must already be limited to `user_id`."""
    org_id = scope.org_id
    now = datetime.now(timezone.utc)
    profile = db.get(Profile, user_id)
    if profile is None:
        raise PermissionError("Member not found")
    name = _text(profile.full_name) or profile.email or "Member"

    kpis = build_overview_kpis(db, scope, period, [Rep(user_id, name, as_utc(profile.created_at))])

    meta = TrainingSession.session_metadata
    at_col = func.coalesce(TrainingSession.completed_at, TrainingSession.started_at)
    overall = func.coalesce(SessionScore.overall_score, SessionReportCard.overall_score)
    history = [
        SimpleNamespace(**{**h._mapping, "at": as_utc(h.at), "score": _num(h.score)})
        for h in db.query(
            at_col.label("at"),
            TrainingSession.duration_seconds.label("duration"),
            meta["mode"].astext.label("mode"),
            meta["scenario_id"].astext.label("scenario_id"),
            meta["course_id"].astext.label("course_id"),
            meta["lms_module_index"].astext.label("index"),
            overall.label("score"),
        )
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(*_gradeable(user_id))
    ]
    practiced = [h for h in history if h.mode != "uploaded_call"]

    card = SessionReportCard
    rows = (
        db.query(
            TrainingSession.id,
            at_col.label("at"),
            TrainingSession.duration_seconds.label("duration"),
            *(meta[k].astext.label(k) for k in _META),
            Persona.name.label("persona"),
            SessionScore.overall_score.label("score"),
            SessionScore.objection_handling_score.label("objection"),
            SessionScore.feedback,
            SessionScore.strengths,
            SessionScore.improvements,
            card.overall_score.label("card_score"),
            card.scenario_title.label("card_title"),
            card.persona_name.label("card_persona"),
            card.difficulty.label("card_difficulty"),
            card.duration_seconds.label("card_duration"),
            card.headline,
            card.summary_paragraph.label("summary"),
            card.metrics_json.label("metrics"),
            card.highlights_json.label("highlights"),
            card.growth_insights_json.label("growth"),
        )
        .outerjoin(Persona, Persona.id == TrainingSession.persona_id)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(card, card.session_id == TrainingSession.id)
        .filter(*_gradeable(user_id), at_col >= period.prior_start, at_col <= period.end)
        .order_by(at_col.desc())
        .all()
    )
    sessions = [_practice_session(r) for r in rows]
    for sid, uid, client, analysis, flagged, at, _ in analyzed_calls_query(
        db, scope, period.prior_start, period.end
    ):
        if is_analyzed(analysis):
            sessions.append(
                _call_session(Call(sid, name, client, as_utc(at), analysis, bool(flagged), uid))
            )
    sessions.sort(key=lambda s: s.at, reverse=True)
    current = [s for s in sessions if s.at >= period.start]
    prior = [s for s in sessions if s.at < period.start]

    teams = _load_teams(db, org_id, user_id)
    courses = _load_courses_detail(db, org_id, user_id, history, now)
    assignments = _load_assignments(
        db,
        org_id,
        user_id,
        {t.id: t.name for t in teams if not t.created},
        courses,
        history,
        period,
        now,
    )

    goals = (
        db.query(RepMonthlyGoal)
        .filter(RepMonthlyGoal.organization_id == org_id, RepMonthlyGoal.user_id == user_id)
        .order_by(RepMonthlyGoal.year.desc(), RepMonthlyGoal.month.desc())
        .limit(6)
        .all()
    )
    setup = (
        db.query(RepPersonalSetup)
        .filter(RepPersonalSetup.organization_id == org_id, RepPersonalSetup.profile_id == user_id)
        .first()
    )
    game = db.get(UserGamification, user_id)
    streak = voice_practice_streak_from_dates(trained_dates_for_user(db, str(user_id)), now.date())
    badges = (
        db.query(Achievement.title, Achievement.description, UserAchievement.unlocked_at)
        .join(UserAchievement, UserAchievement.achievement_id == Achievement.id)
        .filter(UserAchievement.user_id == user_id, UserAchievement.unlocked_at.isnot(None))
        .order_by(UserAchievement.unlocked_at.desc())
    )

    return MemberProfileOut(
        job_title=_text(_dict(profile.onboarding_data).get("job_title")) or None,
        hire_date=profile.hire_date,
        last_login=game.last_login_date if game else None,
        teams=teams,
        summary=kpis.roster[0],
        practice_goal=kpis.weekly_practice_goal,
        target=kpis.skill_focus.target,
        objection=kpis.objection,
        focus_skills=kpis.skill_focus.skills,
        practice_delta=score_delta(
            [s for s in current if not _is_call(s)], [s for s in prior if not _is_call(s)]
        ),
        call_delta=score_delta(
            [s for s in current if _is_call(s)], [s for s in prior if _is_call(s)]
        ),
        practice_seconds=sum(s.duration_seconds for s in current if not _is_call(s)),
        skills=average_skills(current, prior),
        sessions=current[:MAX_SESSIONS],
        courses=courses,
        assignments=assignments,
        goals=[
            ProfileGoalOut(
                year=g.year,
                month=g.month,
                sales=float(g.sales_amount or 0),
                target=float(g.target_amount or 0),
            )
            for g in goals
        ],
        personal_goals=_texts(setup.personal_goals, 8) if setup else [],
        focus_areas=_texts(setup.focus_areas, 8) if setup else [],
        total_sessions=len(practiced),
        total_seconds=sum(h.duration or 0 for h in practiced),
        xp=(game.xp_total or 0) if game else 0,
        level=(game.level or 1) if game else 1,
        streak=streak,
        best_streak=max(streak, (game.streak_longest or 0) if game else 0),
        achievements=[
            ProfileAchievementOut(title=t or "Achievement", description=d or "", unlocked_at=at)
            for t, d, at in badges
        ],
    )
