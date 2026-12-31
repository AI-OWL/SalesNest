"""Manager Overview: KPI cards and skill gaps.

There is no stored floor-ready flag, weekly goal, or call-flag column, so each is
derived here from Hatch progress, scored sessions, assignments, and Call Capture.
"""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field, replace
from datetime import date, datetime, time, timedelta, timezone, tzinfo
from typing import Any, Optional
from urllib.parse import urlencode
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.call_capture.analysis.coaching_analytics import dimension_scores_from_analysis
from app.call_capture.sessions.state_machine import PENDING_REP_REVIEW, RELEASED_TO_ADMIN
from app.features.analytics_v2.metrics import as_utc, mean_or_none
from app.features.analytics_v2.schemas import (
    AttentionRepOut,
    CallAlertsOut,
    CallFlagOut,
    CoachingRepOut,
    FloorReadyOut,
    FloorReadyRepOut,
    ObjectionCategoryOut,
    ObjectionScoreOut,
    OverviewKpisOut,
    RepSkillsOut,
    RosterRepOut,
    SkillFocusOut,
    SkillScoreOut,
)
from app.features.analytics_v2.scope import AnalyticsScope, load_org
from app.features.analytics_v2.timezone_util import validate_iana_timezone, zone_for_org
from app.features.client_compat.notification_feed import INBOX_KEY
from app.features.team.nudge import NUDGE_KEY, recent_nudge
from app.features.team.org_rep_roster import org_sales_rep_clause
from app.features.teams.service import TeamsService
from app.models.call_capture import UnifiedSession
from app.models.course_engine import CourseLessonProgress
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.morning_huddle import CallEvaluation
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.teams import Team, TeamAssignment, TeamMember
from app.models.training_sessions import TrainingSession
from app.models.work_board import WorkBoardItem, WorkBoardItemAssignee

WINDOW_DAYS = 30
WEEKLY_PRACTICE_GOAL = 5  # manager-side benchmark; reps set their own in rep_goals
OBJECTION_TARGET = 80
LMS_PASS_SCORE = 80
CALL_RISK_SCORE = 50  # "At risk" band used by the Call Capture review UI
MAX_CALL_ITEMS = 20
SKILL_WINDOW_DAYS = 14
SKILL_TARGET = 80
MAX_RANGE_DAYS = 366
LOW_SCORE = 65  # matches LOW_SCORE on the frontend skill bars
MIN_MISSED_OBJECTIONS = 2

SKILLS = {
    "payment": "Payment & Monthly Budget Objections",
    "trade_in": "Trade-In Appraisal Pushback",
    "product": "Model & Trim Knowledge",
    "appointment": "Appointment Setting / Phone Control",
    "discovery": "Discovery & Needs Assessment",
}
_SKILL_FOR_CATEGORY = {"Payment": "payment", "Price": "payment", "Trade-in": "trade_in"}
# ponytail: report cards and calls have no dedicated product or appointment score, so value
# articulation and closing stand in. Map new rubric keys here once they exist.
_SKILL_FOR_DIM = {
    "needs discovery": "discovery",
    "discovery": "discovery",
    "value articulation": "product",
    "value": "product",
    "pitch_clarity": "product",
    "closing": "appointment",
}
_PRODUCT_TOPIC = re.compile(r"walk[\s-]?around|\btrims?\b|(product|vehicle|model) knowledge", re.I)
_PLACEHOLDER_INSIGHT = "Not enough transcript to score precisely."
_DONE = {"completed", "graduated"}
_ONBOARDING_AUDIENCES = {"new_hire", "experienced_new_hire"}
_WALKAROUND = re.compile(r"walk[\s-]?around", re.I)
_READINESS = re.compile(
    r"walk[\s-]?around|inventory|\btrims?\b|product knowledge|vehicle knowledge|objection", re.I
)
_LMS_ROLEPLAY = re.compile(r"^lms\.m(\d+)\.roleplay$")
# Order matters: "my trade-in is worth more than that price" is a trade-in objection.
_CATEGORIES = (
    ("Trade-in", re.compile(r"trade[\s-]?in|\btrade\b|\btrading\b|payoff|negative equity", re.I)),
    (
        "Payment",
        re.compile(
            r"payment|per month|a month|/mo\b|monthly|\bapr\b|interest rate|down payment", re.I
        ),
    ),
    (
        "Price",
        re.compile(r"pric|expensive|too much|too high|cost|cheaper|afford|discount|budget", re.I),
    ),
)


@dataclass
class Rep:
    user_id: UUID
    name: str
    joined_at: datetime
    group: Optional[str] = None
    last_active_at: Optional[datetime] = None
    nudged_at: Optional[datetime] = None


@dataclass
class Module:
    title: str
    tags: str = ""
    required: bool = True
    passed_at: Optional[datetime] = None
    key: str = ""  # Hatch module id, or the 1-based blueprint index
    label: str = ""  # display title when `title` also carries an id
    lessons: tuple[str, ...] = ()

    @property
    def text(self) -> str:
        return f"{self.title} {self.tags}"


@dataclass
class Course:
    modules: list[Module]
    assigned_at: Optional[datetime]  # None = started without an enrollment
    onboarding: bool = False
    completed_at: Optional[datetime] = None
    course_id: Optional[UUID] = None
    title: str = ""
    due_at: Optional[datetime] = None


@dataclass
class Scored:
    at: datetime
    score: float
    real_call: bool = False
    objections: list[Any] = field(default_factory=list)


@dataclass
class Call:
    session_id: UUID
    rep_name: str
    client_name: Optional[str]
    at: datetime
    analysis: dict
    flagged_for_1on1: bool = False
    user_id: Optional[UUID] = None
    reviewed: bool = False


@dataclass
class SkillSample:
    """One scored session or call, as inputs for the skill rows."""

    at: datetime
    dims: dict[str, float] = field(default_factory=dict)  # skill key -> score
    objection: Optional[float] = None
    objections: list[Any] = field(default_factory=list)
    topic: str = ""
    overall: Optional[float] = None
    real_call: bool = False
    user_id: Optional[UUID] = None


@dataclass(frozen=True)
class Period:
    """Inclusive calendar days picked on the Overview, as UTC instants."""

    start_date: date
    end_date: date
    start: datetime
    end: datetime
    tz: tzinfo

    @property
    def days(self) -> int:
        return (self.end_date - self.start_date).days + 1

    @property
    def prior_start(self) -> datetime:
        return self.start - timedelta(days=self.days)

    @property
    def practice_goal(self) -> int:
        return max(1, round(WEEKLY_PRACTICE_GOAL * self.days / 7))

    def query(self) -> str:
        return urlencode(
            {"start_date": self.start_date, "end_date": self.end_date, "tz": str(self.tz)}
        )


def resolve_period(
    start: Optional[date], end: Optional[date], tz_name: Optional[str] = None
) -> Optional[Period]:
    """None when no range was asked for, which keeps the default rolling windows."""
    if start is None and end is None:
        return None
    if start is None or end is None:
        raise ValueError("start_date and end_date are both required")
    if end < start:
        raise ValueError("end_date must be >= start_date")
    if (end - start).days >= MAX_RANGE_DAYS or not 2000 <= start.year <= 2100:
        raise ValueError(f"Pick a range of up to {MAX_RANGE_DAYS} days")
    tz: tzinfo = timezone.utc
    if tz_name:
        # Browsers still send legacy names that slim images drop; don't fail the page over one.
        name = {"Asia/Calcutta": "Asia/Kolkata"}.get(tz_name, tz_name)
        try:
            tz = ZoneInfo(validate_iana_timezone(name))
        except ValueError:
            pass
    first = as_utc(datetime.combine(start, time.min, tz))
    last = as_utc(datetime.combine(end + timedelta(days=1), time.min, tz))
    return Period(start, end, first, last - timedelta(microseconds=1), tz)


def _round(value: Optional[float]) -> Optional[int]:
    return None if value is None else int(value + 0.5)


def _dict(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def _list(value: Any) -> list:
    return value if isinstance(value, list) else []


def _coaching(analysis: dict) -> dict:
    return _dict(analysis.get("rep_coaching")) or analysis


def is_analyzed(analysis: Any) -> bool:
    """False for capture failures, empty transcripts, and the non-AI placeholder scores."""
    if not isinstance(analysis, dict) or "capture_failure" in analysis:
        return False
    coaching = _coaching(analysis)
    if "OPENAI_API_KEY" in str(coaching.get("summary") or ""):
        return False
    return bool(coaching.get("overall_score") or dimension_scores_from_analysis(analysis))


def call_overall(analysis: dict) -> Optional[int]:
    raw = _coaching(analysis).get("overall_score")
    if not isinstance(raw, (int, float)):
        return None
    return int(round(raw * 10 if raw <= 10 else raw))


def call_flag_reason(call: Call) -> Optional[str]:
    dims = dimension_scores_from_analysis(call.analysis)
    if "closing" in dims and dims["closing"] < CALL_RISK_SCORE:
        return f"Weak close ({dims['closing']})"
    if _dict(call.analysis.get("admin_coaching")).get("coaching_priority") == "high":
        return "High coaching priority"
    if call.flagged_for_1on1:
        return "Flagged for 1:1"
    overall = _coaching(call.analysis).get("overall_score")
    if not dims and isinstance(overall, (int, float)):
        overall = overall * 10 if overall <= 10 else overall
        if overall < CALL_RISK_SCORE:
            return f"Low call score ({round(overall)})"
    return None


def _readiness(courses: list[Course], month_start: datetime) -> tuple[str, Optional[datetime]]:
    if not courses:
        return "not_enrolled", None
    onboarding = [c for c in courses if c.onboarding] or courses
    done = [c.completed_at for c in onboarding if c.completed_at]
    if not done:
        return "in_onboarding", None
    checks = [
        m
        for c in courses
        if c.assigned_at and c.assigned_at >= month_start
        for m in c.modules
        if m.required and _READINESS.search(m.text)
    ]
    if any(m.passed_at is None for m in checks):
        return "checks_pending", None
    return "ready", max([min(done), *(m.passed_at for m in checks)])


def _ramp(courses: list[Course]) -> tuple[int, int]:
    """(passed, total) modules on the course that decides readiness."""
    pool = [c for c in courses if c.onboarding] or courses

    def counts(c: Course) -> tuple[int, int]:
        mods = [m for m in c.modules if m.required] or c.modules
        return sum(1 for m in mods if m.passed_at), len(mods)

    if not pool:
        return 0, 0
    best = max(pool, key=lambda c: (bool(c.completed_at), counts(c)[0], counts(c)[1]))
    return counts(best)


def _objection_categories(rows: list[Scored]) -> list[ObjectionCategoryOut]:
    raised: Counter = Counter()
    overcome: Counter = Counter()
    for row in rows:
        for item in row.objections:
            item = _dict(item)
            text = str(item.get("objection") or "")
            label = _category(text)
            if label:
                raised[label] += 1
                overcome[label] += item.get("overcome") is True
    return [
        ObjectionCategoryOut(label=name, raised=raised[name], overcome=overcome[name])
        for name in ("Payment", "Trade-in", "Price")
        if raised[name]
    ]


def _missed_objections(samples: list[SkillSample]) -> tuple[int, Optional[str]]:
    """The most-missed objection type, or the total across types when none repeats."""
    missed: Counter = Counter()
    for s in samples:
        for item in s.objections:
            item = _dict(item)
            if item.get("overcome") is False:
                missed[_category(str(item.get("objection") or ""))] += 1
    total = sum(missed.values())
    if total < MIN_MISSED_OBJECTIONS:
        return 0, None
    kind, count = max(
        ((k, n) for k, n in missed.items() if k), key=lambda kv: kv[1], default=(None, 0)
    )
    return (count, kind) if count >= MIN_MISSED_OBJECTIONS else (total, None)


def _category(text: str) -> Optional[str]:
    return next((name for name, rx in _CATEGORIES if rx.search(text)), None)


def report_card_dims(metrics: Any, radar: Any) -> dict[str, float]:
    out: dict[str, float] = {}
    for item in _list(metrics) or _list(radar):
        item = _dict(item)
        if item.get("insight") == _PLACEHOLDER_INSIGHT:
            return {}
        key = _SKILL_FOR_DIM.get(str(item.get("key") or item.get("label") or "").lower())
        score = item.get("score")
        if key and isinstance(score, (int, float)):
            out[key] = float(score)
    return out


def objection_skill(text: str) -> Optional[str]:
    return _SKILL_FOR_CATEGORY.get(_category(text))


def skill_for_dim(dim: str) -> Optional[str]:
    return _SKILL_FOR_DIM.get(dim)


def sample_skills(s: SkillSample) -> dict[str, float]:
    """Unified skill key -> score for one session or call."""
    dims = dict(s.dims)
    if s.overall is not None and _PRODUCT_TOPIC.search(s.topic):
        dims["product"] = s.overall
    if s.objection is not None:
        texts = [s.topic, *(str(_dict(o).get("objection") or "") for o in s.objections)]
        for key in filter(None, map(objection_skill, texts)):
            dims[key] = s.objection
    return dims


def compute_skill_focus(
    now: datetime, samples: list[SkillSample], period: Optional[Period] = None
) -> SkillFocusOut:
    start = now - timedelta(days=SKILL_WINDOW_DAYS)
    if period:
        start, now = period.start, period.end
    recent = sorted((s for s in samples if start <= s.at <= now), key=lambda s: s.at, reverse=True)
    values: dict[str, list[float]] = defaultdict(list)
    for s in recent:
        for key, value in sample_skills(s).items():
            values[key].append(value)

    skills = [
        SkillScoreOut(
            key=key, label=label, score=_round(mean_or_none(values[key])), samples=len(values[key])
        )
        for key, label in SKILLS.items()
    ]
    skills.sort(key=lambda k: (k.score is None, k.score or 0))

    return SkillFocusOut(
        window_days=period.days if period else SKILL_WINDOW_DAYS,
        target=SKILL_TARGET,
        skills=skills,
    )


def _team_skill_focus(
    now: datetime, samples: list[SkillSample], reps: list[Rep], period: Optional[Period]
) -> SkillFocusOut:
    """Team skill scores plus the same breakdown for each rep, weakest rep first."""
    focus = compute_skill_focus(now, samples, period)
    by_rep: dict[UUID, list[SkillSample]] = defaultdict(list)
    for s in samples:
        if s.user_id:
            by_rep[s.user_id].append(s)
    for rep in reps:
        skills = compute_skill_focus(now, by_rep[rep.user_id], period).skills
        scored = [s.score for s in skills if s.score is not None]
        focus.reps.append(
            RepSkillsOut(
                user_id=rep.user_id,
                name=rep.name,
                score=_round(mean_or_none(scored)),
                skills=skills,
            )
        )
    focus.reps.sort(key=lambda r: (r.score is None, r.score or 0, r.name.lower()))
    return focus


def _courses_as_of(courses: list[Course], end: datetime) -> list[Course]:
    """Rewind progress made after a past range ended."""

    def seen(at):
        return at if at and at <= end else None

    return [
        replace(
            c,
            completed_at=seen(c.completed_at),
            modules=[replace(m, passed_at=seen(m.passed_at)) for m in c.modules],
        )
        for c in courses
        if not c.assigned_at or c.assigned_at <= end
    ]


def compute_overview_kpis(
    *,
    now: datetime,
    tz: tzinfo,
    reps: list[Rep],
    courses: dict[UUID, list[Course]],
    practice: dict[UUID, int],
    overdue: dict[UUID, int],
    scores: list[Scored],
    calls: list[Call],
    samples: Optional[list[SkillSample]] = None,
    period: Optional[Period] = None,
) -> OverviewKpisOut:
    goal = WEEKLY_PRACTICE_GOAL
    past = False
    if period:
        past = period.end < now
        now = min(now, period.end)
        goal = period.practice_goal
    today = now.astimezone(tz).date()
    week_start = datetime.combine(today - timedelta(days=today.weekday()), time.min, tz)
    month_start = datetime.combine(today.replace(day=1), time.min, tz)
    window_start = now - timedelta(days=WINDOW_DAYS)
    prior_start = window_start - timedelta(days=WINDOW_DAYS)
    if period:
        window_start, prior_start, week_start = period.start, period.prior_start, period.start
        month_start = min(month_start, window_start)

    rep_scores: dict[UUID, list[float]] = defaultdict(list)
    rep_samples: dict[UUID, list[SkillSample]] = defaultdict(list)
    rep_flags: Counter = Counter()
    for c in calls:
        if c.user_id and not c.reviewed and window_start <= c.at <= now and call_flag_reason(c):
            rep_flags[c.user_id] += 1
    for s in samples or []:
        if s.user_id and window_start <= s.at <= now:
            rep_samples[s.user_id].append(s)
            if s.overall is not None and not s.real_call:
                rep_scores[s.user_id].append(s.overall)

    ready_rows: list[FloorReadyRepOut] = []
    attention: list[AttentionRepOut] = []
    coaching: list[CoachingRepOut] = []
    roster: list[RosterRepOut] = []
    gained = 0
    for rep in sorted(reps, key=lambda r: r.name.lower()):
        rep_courses = courses.get(rep.user_id, [])
        if past:
            rep_courses = _courses_as_of(rep_courses, now)
        status, ready_at = _readiness(rep_courses, month_start)
        gained += bool(ready_at and ready_at >= week_start)
        ready_rows.append(FloorReadyRepOut(user_id=rep.user_id, name=rep.name, status=status))

        sessions = practice.get(rep.user_id, 0)
        row = AttentionRepOut(
            user_id=rep.user_id,
            name=rep.name,
            overdue=overdue.get(rep.user_id, 0),
            practice_sessions=sessions,
            # Reps in their first week haven't had a full week to meet the goal.
            missed_goal=sessions < goal and rep.joined_at <= now - timedelta(days=7),
            uncertified_walkarounds=sum(
                1
                for c in rep_courses
                if c.assigned_at and not c.completed_at
                for m in c.modules
                if m.required and m.passed_at is None and _WALKAROUND.search(m.text)
            ),
        )
        behind = bool(row.overdue or row.missed_goal or row.uncertified_walkarounds)
        if behind:
            attention.append(row)
        avg = _round(mean_or_none(rep_scores[rep.user_id]))

        mine = rep_samples[rep.user_id]
        call_scores = [s.overall for s in mine if s.real_call and s.overall is not None]
        call_avg = _round(mean_or_none(call_scores))
        worst = min((v for v in (avg, call_avg) if v is not None), default=None)
        flagged = rep_flags[rep.user_id]
        needs = bool(behind or flagged or (worst is not None and worst < LOW_SCORE))
        missed, kind = _missed_objections(mine)
        new_hire = status == "in_onboarding" and any(c.onboarding for c in rep_courses)
        entry = CoachingRepOut(
            **row.model_dump(),
            status=status,
            group=rep.group or ("New hire" if new_hire else None),
            practice_score=avg,
            practice_scored=len(rep_scores[rep.user_id]),
            call_score=call_avg,
            calls_scored=len(call_scores),
            flagged_calls=flagged,
            missed_objections=missed,
            missed_objection_type=kind,
            urgent=bool(flagged or row.overdue) or (worst is not None and worst < CALL_RISK_SCORE),
        )
        if needs:
            coaching.append(entry)
        done, total = _ramp(rep_courses)
        seen = [m.passed_at for c in rep_courses for m in c.modules if m.passed_at]
        if rep.last_active_at:
            seen.append(rep.last_active_at)
        roster.append(
            RosterRepOut(
                **entry.model_dump(),
                needs_attention=needs,
                team=rep.group,
                modules_done=done,
                modules_total=total,
                last_active_at=max(seen, default=None),
                nudged_at=rep.nudged_at,
            )
        )

    ready = sum(r.status == "ready" for r in ready_rows)
    ready_rows.sort(key=lambda r: r.status != "ready")
    attention.sort(key=lambda r: (-r.overdue, -r.uncertified_walkarounds, r.practice_sessions))
    coaching.sort(
        key=lambda r: (
            not r.urgent,
            -r.flagged_calls,
            -r.overdue,
            min((v for v in (r.practice_score, r.call_score) if v is not None), default=101),
            -r.uncertified_walkarounds,
            r.practice_sessions,
        )
    )

    current = [s for s in scores if window_start <= s.at <= now]
    prior = [s.score for s in scores if prior_start <= s.at < window_start]
    roleplay = [s.score for s in current if not s.real_call]
    real = [s.score for s in current if s.real_call]
    score, previous = _round(mean_or_none(roleplay + real)), _round(mean_or_none(prior))

    recent_calls = sorted(
        (c for c in calls if window_start <= c.at <= now), key=lambda c: c.at, reverse=True
    )
    flags = [
        CallFlagOut(
            session_id=c.session_id, rep_name=c.rep_name, client_name=c.client_name, reason=reason
        )
        for c in recent_calls
        if (reason := call_flag_reason(c))
    ]

    return OverviewKpisOut(
        skill_focus=_team_skill_focus(now, samples or [], reps, period),
        window_days=period.days if period else WINDOW_DAYS,
        weekly_practice_goal=goal,
        floor_ready=FloorReadyOut(
            ready=ready,
            total=len(reps),
            pct=_round(ready / len(reps) * 100) if reps else None,
            gained_this_week=gained,
            reps=ready_rows,
        ),
        objection=ObjectionScoreOut(
            score=score,
            previous=previous,
            delta=None if score is None or previous is None else score - previous,
            target=OBJECTION_TARGET,
            roleplay_score=_round(mean_or_none(roleplay)),
            roleplay_count=len(roleplay),
            real_call_score=_round(mean_or_none(real)),
            real_call_count=len(real),
            categories=_objection_categories(current),
        ),
        attention=attention,
        coaching=coaching,
        roster=roster,
        call_alerts=CallAlertsOut(
            flags=len(flags), analyzed_calls=len(recent_calls), items=flags[:MAX_CALL_ITEMS]
        ),
    )


def _first(*values: Optional[datetime]) -> Optional[datetime]:
    return next((as_utc(v) for v in values if v is not None), None)


def _tags(value: Any) -> str:
    return " ".join(str(t) for t in _list(value))


def _load_courses(
    db: Session,
    org_id: UUID,
    rep_ids: list[UUID],
    started: frozenset[tuple[UUID, UUID]] = frozenset(),
) -> tuple[dict[UUID, list[Course]], list[HatchEnrollment], set[tuple[UUID, UUID]]]:
    enrollments = (
        db.query(HatchEnrollment)
        .filter(HatchEnrollment.organization_id == org_id, HatchEnrollment.user_id.in_(rep_ids))
        .all()
    )
    by_key = {(e.user_id, e.course_id): e for e in enrollments}

    # Course-player modules are passed by the final roleplay, keyed by 1-based blueprint index.
    lms_passed: dict[tuple[UUID, UUID], dict[int, datetime]] = defaultdict(dict)
    for uid, cid, lesson_id, updated in db.query(
        CourseLessonProgress.user_id,
        CourseLessonProgress.course_id,
        CourseLessonProgress.lesson_id,
        CourseLessonProgress.updated_at,
    ).filter(
        CourseLessonProgress.organization_id == org_id,
        CourseLessonProgress.user_id.in_(rep_ids),
        CourseLessonProgress.lesson_id.like("lms.m%.roleplay"),
        CourseLessonProgress.needs_retry == 0,
    ):
        if match := _LMS_ROLEPLAY.match(lesson_id):
            lms_passed[(uid, cid)][int(match.group(1))] = as_utc(updated)

    # The voice roleplay result is only copied to player progress if the rep returns to it.
    meta = TrainingSession.session_metadata
    for uid, cid, idx, at in (
        db.query(
            TrainingSession.user_id,
            meta["course_id"].astext,
            meta["lms_module_index"].astext,
            func.coalesce(TrainingSession.completed_at, TrainingSession.started_at),
        )
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(rep_ids),
            TrainingSession.status == "completed",
            meta["mode"].astext == "lms_module_roleplay",
            SessionScore.overall_score >= LMS_PASS_SCORE,
        )
    ):
        try:
            passed = lms_passed[(uid, UUID(cid))]
            index = int(idx)
        except (TypeError, ValueError):
            continue
        passed[index] = min(passed.get(index, as_utc(at)), as_utc(at))

    keys = set(by_key) | set(lms_passed) | set(started)
    course_ids = {cid for _, cid in keys}
    if not course_ids:
        return {}, [], set()

    course_rows = {
        c.id: c
        for c in db.query(
            HatchCourse.id,
            HatchCourse.title,
            HatchCourse.status,
            HatchCourse.library_audience,
            HatchCourse.blueprint["modules"].label("modules"),
        ).filter(HatchCourse.id.in_(course_ids))
    }
    hatch_modules: dict[UUID, list] = defaultdict(list)
    for m in (
        db.query(
            HatchModule.id,
            HatchModule.course_id,
            HatchModule.title,
            HatchModule.is_required,
            HatchModule.module_metadata["skillTags"].label("tags"),
        )
        .filter(HatchModule.course_id.in_(course_ids))
        .order_by(HatchModule.order_index)
    ):
        hatch_modules[m.course_id].append(m)

    module_passed: dict[tuple[UUID, UUID], datetime] = {}
    if enrollments:
        for eid, mid, completed, updated in db.query(
            HatchModuleProgress.enrollment_id,
            HatchModuleProgress.module_id,
            HatchModuleProgress.completed_at,
            HatchModuleProgress.updated_at,
        ).filter(
            HatchModuleProgress.enrollment_id.in_([e.id for e in enrollments]),
            HatchModuleProgress.status == "completed",
        ):
            module_passed[(eid, mid)] = _first(completed, updated)

    out: dict[UUID, list[Course]] = defaultdict(list)
    done_keys: set[tuple[UUID, UUID]] = set()
    for uid, cid in keys:
        course = course_rows.get(cid)
        if course is None:
            continue
        enr = by_key.get((uid, cid))
        blueprint = [_dict(m) for m in _list(course.modules)]
        if blueprint:
            passed = lms_passed.get((uid, cid), {})
            modules = [
                Module(
                    title=f"{m.get('title') or ''} {m.get('id') or ''}",
                    tags=_tags(m.get("skillTags")),
                    passed_at=passed.get(i),
                    key=str(i),
                    label=str(m.get("title") or f"Module {i}"),
                    lessons=tuple(str(_dict(x).get("id")) for x in _list(m.get("lessons"))),
                )
                for i, m in enumerate(blueprint, start=1)
            ]
        else:
            modules = [
                Module(
                    title=m.title or "",
                    tags=_tags(m.tags),
                    required=bool(m.is_required),
                    passed_at=module_passed.get((enr.id, m.id)) if enr else None,
                    key=str(m.id),
                )
                for m in hatch_modules.get(cid, [])
            ]

        completed_at = None
        if enr and (enr.status in _DONE or enr.graduated_at):
            completed_at = _first(enr.completed_at, enr.graduated_at, enr.updated_at)
        elif blueprint and all(m.passed_at for m in modules):
            completed_at = max(m.passed_at for m in modules)
        if completed_at:
            done_keys.add((uid, cid))
        elif course.status == "archived":
            continue
        out[uid].append(
            Course(
                modules=modules,
                assigned_at=as_utc(enr.enrolled_at) if enr else None,
                onboarding=course.library_audience in _ONBOARDING_AUDIENCES,
                completed_at=completed_at,
                course_id=cid,
                title=course.title or "",
                due_at=_first(enr.target_finish_at) if enr else None,
            )
        )
    return out, enrollments, done_keys


def _load_overdue(
    db: Session,
    org_id: UUID,
    rep_ids: list[UUID],
    enrollments: list[HatchEnrollment],
    done_keys: set[tuple[UUID, UUID]],
    now: datetime,
    tz: tzinfo,
) -> Counter:
    # One overdue entry per (rep, course) so mirrored sources aren't double counted.
    seen: set[tuple[UUID, Any]] = set()
    for e in enrollments:
        if e.target_finish_at and as_utc(e.target_finish_at) < now:
            if (e.user_id, e.course_id) not in done_keys:
                seen.add((e.user_id, e.course_id))

    items = (
        db.query(WorkBoardItem)
        .filter(
            WorkBoardItem.organization_id == org_id,
            WorkBoardItem.status != "done",
            WorkBoardItem.due_date < now.astimezone(tz).date(),
            WorkBoardItem.kind.notin_(("course_unassigned", "scenario_unassigned")),
        )
        .all()
    )
    if items:
        extra: dict[UUID, set[UUID]] = defaultdict(set)
        for item_id, pid in db.query(
            WorkBoardItemAssignee.work_board_item_id, WorkBoardItemAssignee.profile_id
        ).filter(WorkBoardItemAssignee.work_board_item_id.in_([i.id for i in items])):
            extra[item_id].add(pid)
        for item in items:
            for uid in extra[item.id] | {item.assignee_id}:
                if uid and (uid, item.source_course_id) not in done_keys:
                    seen.add((uid, item.source_course_id or item.id))

    # ponytail: one completion lookup per overdue team assignment per rep; batch if this grows.
    teams = TeamsService()
    for assignment, uid in (
        db.query(TeamAssignment, TeamMember.user_id)
        .join(Team, Team.id == TeamAssignment.team_id)
        .join(TeamMember, TeamMember.team_id == Team.id)
        .filter(
            Team.organization_id == org_id,
            Team.archived_at.is_(None),
            TeamMember.removed_at.is_(None),
            TeamMember.user_id.in_(rep_ids),
            TeamAssignment.deleted_at.is_(None),
            TeamAssignment.due_at < now,
        )
    ):
        key = (uid, assignment.ref_id or assignment.id)
        if key in seen or key in done_keys:
            continue
        if not teams._assignment_complete_for_user(db, assignment, uid):
            seen.add(key)
    return Counter(uid for uid, _ in seen)


def load_reps(db: Session, scope: AnalyticsScope) -> list[Rep]:
    rep_q = db.query(Profile.id, Profile.full_name, Profile.email, Profile.created_at).filter(
        org_sales_rep_clause(scope.org_id)
    )
    if scope.allowed_user_ids is not None:
        rep_q = rep_q.filter(Profile.id.in_(list(scope.allowed_user_ids)))
    return [
        Rep(uid, (name or "").strip() or email or "Rep", as_utc(created))
        for uid, name, email, created in rep_q.all()
    ]


def analyzed_calls_query(
    db: Session, scope: AnalyticsScope, since: datetime, until: Optional[datetime] = None
):
    call_at = func.coalesce(UnifiedSession.started_at, UnifiedSession.created_at)
    q = (
        db.query(
            UnifiedSession.id,
            UnifiedSession.sales_rep_id,
            UnifiedSession.client_name,
            UnifiedSession.ai_analysis,
            UnifiedSession.flagged_for_1on1,
            call_at.label("at"),
            Profile.full_name,
        )
        .outerjoin(Profile, Profile.id == UnifiedSession.sales_rep_id)
        .filter(
            UnifiedSession.organization_id == scope.org_id,
            UnifiedSession.state.in_((PENDING_REP_REVIEW, RELEASED_TO_ADMIN)),
            call_at >= since,
        )
    )
    if until is not None:
        q = q.filter(call_at <= until)
    if scope.allowed_user_ids is not None:
        q = q.filter(UnifiedSession.sales_rep_id.in_(list(scope.allowed_user_ids)))
    return q


def unreviewed_calls(q):
    return q.outerjoin(CallEvaluation, CallEvaluation.session_id == UnifiedSession.id).filter(
        func.coalesce(CallEvaluation.reviewed_by_manager, False).is_(False),
        # A score or note left on the review page also counts as reviewed.
        UnifiedSession.manager_score.is_(None),
        func.coalesce(func.trim(UnifiedSession.manager_coaching_notes), "") == "",
    )


def _mark_reviewed(db: Session, scope: AnalyticsScope, calls: list[Call], since, until) -> None:
    flagged = [c for c in calls if call_flag_reason(c)]
    if not flagged:
        return
    try:
        with db.begin_nested():
            open_ids = {
                sid
                for (sid,) in unreviewed_calls(analyzed_calls_query(db, scope, since, until))
                .with_entities(UnifiedSession.id)
                .filter(UnifiedSession.id.in_([c.session_id for c in flagged]))
            }
    except ProgrammingError:  # morning huddle tables not migrated yet
        return
    for c in flagged:
        c.reviewed = c.session_id not in open_ids


def _load_groups(db: Session, scope: AnalyticsScope, reps: list[Rep]) -> None:
    """Label each rep with their team (the filtered one first), else their job title."""
    ids = [r.user_id for r in reps]
    groups: dict[UUID, str] = {}
    rows = (
        db.query(TeamMember.user_id, Team.id, Team.name)
        .join(Team, Team.id == TeamMember.team_id)
        .filter(
            Team.organization_id == scope.org_id,
            Team.archived_at.is_(None),
            TeamMember.removed_at.is_(None),
            TeamMember.user_id.in_(ids),
        )
        .order_by(Team.name)
    )
    for uid, team_id, name in rows:
        if team_id == scope.target_id or uid not in groups:
            groups[uid] = name
    for uid, title in db.query(Profile.id, Profile.onboarding_data["job_title"].astext).filter(
        Profile.id.in_(ids)
    ):
        if (title or "").strip():
            groups.setdefault(uid, title.strip())
    for r in reps:
        r.group = groups.get(r.user_id)


def _load_last_active(db: Session, scope: AnalyticsScope, reps: list[Rep], now: datetime):
    """Latest practice, course work, or captured call, regardless of the selected range."""
    ids = [r.user_id for r in reps]
    if not ids:
        return
    latest: dict[UUID, datetime] = {}
    for q in (
        db.query(
            TrainingSession.user_id,
            func.max(func.coalesce(TrainingSession.completed_at, TrainingSession.started_at)),
        )
        .filter(TrainingSession.user_id.in_(ids), TrainingSession.status == "completed")
        .group_by(TrainingSession.user_id),
        db.query(CourseLessonProgress.user_id, func.max(CourseLessonProgress.updated_at))
        .filter(
            CourseLessonProgress.organization_id == scope.org_id,
            CourseLessonProgress.user_id.in_(ids),
        )
        .group_by(CourseLessonProgress.user_id),
        db.query(HatchEnrollment.user_id, func.max(HatchModuleProgress.updated_at))
        .join(HatchModuleProgress, HatchModuleProgress.enrollment_id == HatchEnrollment.id)
        .filter(
            HatchEnrollment.organization_id == scope.org_id,
            HatchEnrollment.user_id.in_(ids),
            HatchModuleProgress.started_at.isnot(None),
        )
        .group_by(HatchEnrollment.user_id),
        db.query(
            UnifiedSession.sales_rep_id,
            func.max(func.coalesce(UnifiedSession.started_at, UnifiedSession.created_at)),
        )
        .filter(
            UnifiedSession.organization_id == scope.org_id,
            UnifiedSession.sales_rep_id.in_(ids),
            UnifiedSession.state.in_((PENDING_REP_REVIEW, RELEASED_TO_ADMIN)),
        )
        .group_by(UnifiedSession.sales_rep_id),
    ):
        for uid, at in q:
            if at:
                latest[uid] = max(as_utc(at), latest.get(uid, as_utc(at)))
    nudges = dict(
        db.query(Profile.id, Profile.onboarding_data[INBOX_KEY][NUDGE_KEY].astext)
        .filter(Profile.id.in_(ids))
        .all()
    )
    for r in reps:
        r.last_active_at = latest.get(r.user_id)
        r.nudged_at = recent_nudge(nudges.get(r.user_id), now)


def load_activity(
    db: Session,
    scope: AnalyticsScope,
    reps: list[Rep],
    now: datetime,
    since: datetime,
    period: Optional[Period] = None,
):
    """Practice counts, objection scores, analyzed calls, and skill samples since `since`."""
    rep_ids = [r.user_id for r in reps]
    names = {r.user_id: r.name for r in reps}
    meta = TrainingSession.session_metadata
    at_col = func.coalesce(TrainingSession.completed_at, TrainingSession.started_at)
    practice: Counter = Counter()
    scores: list[Scored] = []
    samples: list[SkillSample] = []
    skill_since = since if period else now - timedelta(days=SKILL_WINDOW_DAYS)
    practice_since = period.start if period else now - timedelta(days=7)
    until = period.end if period else None
    for uid, at, mode, score, objections, overall, topic, module, metrics, radar in (
        db.query(
            TrainingSession.user_id,
            at_col,
            meta["mode"].astext,
            SessionScore.objection_handling_score,
            SessionScore.feedback["objections"]["details"],
            func.coalesce(SessionScore.overall_score, SessionReportCard.overall_score),
            func.coalesce(meta["scenario_title"].astext, SessionReportCard.scenario_title),
            meta["module_title"].astext,
            SessionReportCard.metrics_json,
            SessionReportCard.growth_insights_json["skill_radar"],
        )
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(rep_ids),
            TrainingSession.status == "completed",
            at_col >= since,
            *([at_col <= until] if until else []),
            func.coalesce(meta["evaluation_status"].astext, "gradeable").notin_(
                ("incomplete", "evaluation_unavailable")
            ),
        )
    ):
        at = as_utc(at)
        uploaded = mode == "uploaded_call"
        if not uploaded and at >= practice_since:
            practice[uid] += 1
        if score is not None:
            scores.append(Scored(at, float(score), uploaded, _list(objections)))
        if at >= skill_since and overall is not None:
            samples.append(
                SkillSample(
                    at=at,
                    dims=report_card_dims(metrics, radar),
                    objection=None if score is None else float(score),
                    objections=_list(objections),
                    topic=f"{topic or ''} {module or ''}",
                    overall=float(overall),
                    real_call=uploaded,
                    user_id=uid,
                )
            )

    call_q = analyzed_calls_query(db, scope, since, until)
    calls: list[Call] = []
    for sid, uid, client, analysis, flagged, at, full_name in call_q:
        if not is_analyzed(analysis):
            continue
        at = as_utc(at)
        name = names.get(uid) or (full_name or "").strip() or "Rep"
        calls.append(Call(sid, name, client, at, analysis, bool(flagged), uid))
        dims = dimension_scores_from_analysis(analysis)
        obj = dims.get("objection_handling")
        if uid not in names:
            continue
        details = _list(_dict(_coaching(analysis).get("objection_handling")).get("objections"))
        if obj is not None:
            scores.append(Scored(at, float(obj), True, details))
        if at >= skill_since:
            samples.append(
                SkillSample(
                    at=at,
                    dims={
                        _SKILL_FOR_DIM[k]: float(v) for k, v in dims.items() if k in _SKILL_FOR_DIM
                    },
                    objection=None if obj is None else float(obj),
                    objections=details,
                    overall=call_overall(analysis) or mean_or_none(list(dims.values())),
                    real_call=True,
                    user_id=uid,
                )
            )

    return practice, scores, calls, samples


def build_overview_kpis(
    db: Session,
    scope: AnalyticsScope,
    period: Optional[Period] = None,
    reps: Optional[list[Rep]] = None,
) -> OverviewKpisOut:
    now = datetime.now(timezone.utc)
    tz = period.tz if period else zone_for_org(load_org(db, scope.org_id))
    since = period.prior_start if period else now - timedelta(days=WINDOW_DAYS * 2)

    if reps is None:
        reps = load_reps(db, scope)
    rep_ids = [r.user_id for r in reps]

    courses, enrollments, done_keys = _load_courses(db, scope.org_id, rep_ids)
    overdue = _load_overdue(
        db,
        scope.org_id,
        rep_ids,
        enrollments,
        done_keys,
        min(now, period.end) if period else now,
        tz,
    )

    practice, scores, calls, samples = load_activity(db, scope, reps, now, since, period)
    _mark_reviewed(db, scope, calls, since, period.end if period else None)
    _load_groups(db, scope, reps)
    _load_last_active(db, scope, reps, now)
    return compute_overview_kpis(
        period=period,
        samples=samples,
        now=now,
        tz=tz,
        reps=reps,
        courses=courses,
        practice=practice,
        overdue=overdue,
        scores=scores,
        calls=calls,
    )
