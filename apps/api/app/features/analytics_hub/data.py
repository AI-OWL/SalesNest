"""Who may see what, and the batched queries behind every analytics tab."""

from __future__ import annotations

import hashlib
import logging
import math
import re
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Optional
from uuid import UUID

from sqlalchemy import func, text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.call_capture.analysis.coaching_analytics import dimension_scores_from_analysis
from app.call_capture.sessions.state_machine import PENDING_REP_REVIEW, RELEASED_TO_ADMIN
from app.features.analytics_v2.metrics import as_utc, mean_or_none
from app.features.analytics_v2.overview_kpis import (
    _PLACEHOLDER_INSIGHT,
    _PRODUCT_TOPIC,
    LOW_SCORE,
    Call,
    Course,
    Period,
    _category,
    _coaching,
    _dict,
    _list,
    _load_courses,
    call_flag_reason,
    is_analyzed,
    objection_skill,
    resolve_period,
)
from app.features.analytics_v2.timezone_util import zone_for_org
from app.features.call_review.service import (
    _GENERIC_CLIENT,
    _norm,
    outcome_of,
    score_of,
    source_label,
)
from app.features.owner_portfolio.tenancy import (
    is_shared_onboarding_placeholder,
    list_child_dealerships,
)
from app.features.team.org_rep_roster import org_sales_rep_role_clause
from app.models.call_capture import UnifiedSession
from app.models.course_engine import CourseLessonProgress
from app.models.hatch_enrollments import HatchEnrollment
from app.models.morning_huddle import CallEvaluation, RoleplayAssignment
from app.models.organizations import Organization
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.teams import Team, TeamMember
from app.models.training_sessions import TrainingSession

from .schemas import AnalyticsFilters

logger = logging.getLogger(__name__)

DEFAULT_ROLE = "Sales rep"
UPLOADED = "Uploaded call"

SKILLS = {
    "discovery": "Discovery",
    "payment": "Payment/Budget Objections",
    "trade_in": "Trade-In Pushback",
    "product": "Model Knowledge",
    "phone_control": "Phone Control",
    "closing": "Closing",
}
# ponytail: neither rubric scores product knowledge or phone control directly, so value
# articulation and listening balance stand in. Map dedicated keys here once they exist.
_DIM_SKILL = {
    "needs discovery": "discovery",
    "discovery": "discovery",
    "value articulation": "product",
    "value": "product",
    "pitch_clarity": "product",
    "active listening": "phone_control",
    "listening": "phone_control",
    "talk_listen": "phone_control",
    "closing": "closing",
}
_OBJECTION_DIMS = ("objection handling", "objections", "objection_handling")
_PHONE_TOPIC = re.compile(r"appointment|phone[\s-]?(up|control|call)|cold call|inbound call", re.I)

_EXTRA_CATEGORIES = (
    (
        "Timing",
        re.compile(
            r"not ready|later|timing|next (month|year|week)|think about|wait|busy|no time", re.I
        ),
    ),
    (
        "Competition",
        re.compile(
            r"competit|another dealer|other dealer|elsewhere|shopping around|already (have|use|work)",
            re.I,
        ),
    ),
    (
        "Decision maker",
        re.compile(r"spouse|wife|husband|partner|boss|manager|approval|check with", re.I),
    ),
    (
        "Availability",
        re.compile(r"in stock|availability|inventory|colou?r|backorder|out of stock", re.I),
    ),
    ("Trust", re.compile(r"trust|scam|warranty|reliab|review|guarantee|risk", re.I)),
    ("Need", re.compile(r"not interested|don'?t need|no need|not looking|happy with", re.I)),
)


def objection_category(value: str) -> str:
    return _category(value) or next(
        (name for name, rx in _EXTRA_CATEGORIES if rx.search(value)), "Other"
    )


def num(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if math.isfinite(n) else None


def optional(db: Session, fn: Callable[[], list]) -> list:
    """Rows from a table whose manual migration may not have run yet."""
    try:
        with db.begin_nested():
            return fn()
    except ProgrammingError as e:
        if (getattr(e.orig, "pgcode", None) or getattr(e.orig, "sqlstate", None)) != "42P01":
            raise
        logger.warning("Analytics skipped a table that isn't migrated: %s", e.orig)
        return []


# --- scope ---


@dataclass
class Rooftop:
    id: UUID
    name: str
    compare: bool = True


@dataclass
class Member:
    id: UUID
    org_id: UUID
    name: str
    role: str
    joined_at: datetime


@dataclass
class Scope:
    viewer: str  # rep | manager | owner
    viewer_id: UUID
    can_assign: bool
    rooftops: list[Rooftop]  # everything the viewer may pick
    selected: list[UUID]
    roster: list[Member]  # every rep in `selected` the viewer may see
    members: list[Member]  # roster after the role filter
    period: Period
    granularity: str
    source: str
    filtered: bool  # True when org-wide, unattributed data must stay hidden

    @property
    def ids(self) -> list[UUID]:
        return [m.id for m in self.members]

    @property
    def by_id(self) -> dict[UUID, Member]:
        return {m.id: m for m in self.members}

    @property
    def names(self) -> dict[UUID, str]:
        return {r.id: r.name for r in self.rooftops}

    def day(self, at: datetime) -> date:
        return at.astimezone(self.period.tz).date()

    def bucket(self, d: date) -> date:
        return d - timedelta(days=d.weekday()) if self.granularity == "week" else d

    def buckets(self) -> list[date]:
        step = timedelta(days=7 if self.granularity == "week" else 1)
        b, out = self.bucket(self.period.start_date), []
        while b <= self.period.end_date:
            out.append(b)
            b += step
        return out

    def current(self, at: datetime) -> bool:
        return self.period.start <= at <= self.period.end

    def prior(self, at: datetime) -> bool:
        return self.period.prior_start <= at < self.period.start

    def allows(self, real: bool) -> bool:
        return self.source == "all" or (self.source == "real_calls") == real


def display_name(full: Optional[str], first: Any, last: Any, email: Optional[str]) -> str:
    name = " ".join((full or "").split())
    if not name:
        name = " ".join(str(x).strip() for x in (first, last) if isinstance(x, str) and x.strip())
    return name or (email or "").strip() or "Unnamed rep"


def access(db: Session, auth) -> tuple[str, list[Organization]]:
    """Reps and managers get their own rooftop; owners get every rooftop in their group."""
    if auth.org_id is None:
        raise PermissionError("Organization context required")
    if auth.is_owner:
        units = list_child_dealerships(db, auth.home_org_id)
        if units:
            return "owner", units
    viewer = "manager" if auth.is_admin else "rep"
    if is_shared_onboarding_placeholder(auth.org_id):
        viewer = "rep"  # strangers share this org until they onboard
    org = db.get(Organization, auth.org_id)
    if org is None:
        raise PermissionError("Organization not found")
    return ("owner" if auth.is_owner and viewer != "rep" else viewer), [org]


def load_roster(db: Session, org_ids: list[UUID], only: Optional[UUID] = None) -> list[Member]:
    data = Profile.onboarding_data
    q = db.query(
        Profile.id,
        Profile.organization_id,
        Profile.full_name,
        Profile.email,
        Profile.created_at,
        data["first_name"].astext,
        data["last_name"].astext,
        data["job_title"].astext,
    ).filter(Profile.organization_id.in_(org_ids))
    q = q.filter(Profile.id == only) if only else q.filter(org_sales_rep_role_clause())
    rows = q.all()
    teams: dict[UUID, str] = {}
    if rows:
        for uid, name in (
            db.query(TeamMember.user_id, Team.name)
            .join(Team, Team.id == TeamMember.team_id)
            .filter(
                Team.organization_id.in_(org_ids),
                Team.archived_at.is_(None),
                TeamMember.removed_at.is_(None),
                TeamMember.user_id.in_([r[0] for r in rows]),
            )
            .order_by(Team.name.desc())
        ):
            teams[uid] = name
    return [
        Member(
            uid,
            org,
            display_name(full, first, last, email),
            (teams.get(uid) or " ".join((title or "").split()))[:80] or DEFAULT_ROLE,
            as_utc(created),
        )
        for uid, org, full, email, created, first, last, title in rows
    ]


def period_for(f: AnalyticsFilters, tz) -> tuple[Period, str]:
    if f.date_range == "custom":
        start, end = f.start_date, f.end_date
    else:
        end = datetime.now(tz).date()
        start = end - timedelta(days=int(f.date_range[:-1]) - 1)
    period = resolve_period(start, end, str(tz))
    return period, "week" if period.days > 31 else "day"


def resolve(db: Session, auth, f: AnalyticsFilters) -> Scope:
    viewer, orgs = access(db, auth)
    if f.rooftop_id and f.rooftop_id not in {o.id for o in orgs}:
        raise PermissionError("You don't have access to that rooftop")
    chosen = [o for o in orgs if not f.rooftop_id or o.id == f.rooftop_id]
    ids = [o.id for o in chosen]
    roster = load_roster(db, ids, auth.user_id if viewer == "rep" else None)
    members = roster
    if f.role:
        members = [m for m in roster if m.role.lower() == f.role.lower()]
        if not members:
            raise ValueError("Unknown role for this rooftop")
    period, granularity = period_for(f, zone_for_org(chosen[0]))
    return Scope(
        viewer=viewer,
        viewer_id=auth.user_id,
        can_assign=viewer != "rep" and auth.is_admin,
        rooftops=[Rooftop(o.id, o.name, o.team_comparison_enabled is not False) for o in orgs],
        selected=ids,
        roster=roster,
        members=members,
        period=period,
        granularity=granularity,
        source=f.source,
        filtered=viewer == "rep" or bool(f.role),
    )


# --- activity ---


@dataclass
class Activity:
    """One completed roleplay or one analyzed real call."""

    id: UUID
    rep_id: UUID
    org_id: UUID
    at: datetime
    score: Optional[float]
    real: bool = False
    skills: dict[str, float] = field(default_factory=dict)
    objections: list[tuple[str, Optional[bool]]] = field(default_factory=list)
    scenario_id: Optional[str] = None
    # real calls
    captured: bool = False
    source: str = ""
    client: Optional[str] = None
    outcome: str = "unclear"
    flag: Optional[str] = None
    reviewed: bool = False
    evaluation_id: Optional[UUID] = None
    analysis: dict = field(default_factory=dict)
    started: Optional[datetime] = None
    participants: str = ""
    # delivery inputs
    duration: Optional[float] = None
    talk_pct: Optional[float] = None
    wpm: Optional[float] = None
    fillers: Optional[float] = None
    tone: Optional[float] = None


def _objections(raw: Any) -> list[tuple[str, Optional[bool]]]:
    out = []
    for o in map(_dict, _list(raw)):
        t = " ".join(str(o.get("objection") or "").split())
        if t:
            won = o.get("overcome")
            out.append((t, won if isinstance(won, bool) else None))
    return out


def skills_of(
    dims: dict[str, float],
    objections: list[tuple[str, Optional[bool]]],
    topic: str = "",
    overall: Optional[float] = None,
    objection_score: Optional[float] = None,
) -> dict[str, float]:
    out = {_DIM_SKILL[k]: v for k, v in dims.items() if k in _DIM_SKILL}
    if overall is not None:
        if _PRODUCT_TOPIC.search(topic):
            out["product"] = overall
        if _PHONE_TOPIC.search(topic):
            out["phone_control"] = overall
    if objection_score is None:
        objection_score = next((dims[k] for k in _OBJECTION_DIMS if k in dims), None)
    if objection_score is not None:
        for t in [topic, *(o for o, _ in objections)]:
            if key := objection_skill(t):
                out[key] = objection_score
    return out


def card_dims(metrics: Any, radar: Any) -> dict[str, float]:
    items = [_dict(m) for m in (_list(metrics) or _list(radar))]
    if any(m.get("insight") == _PLACEHOLDER_INSIGHT for m in items):
        return {}
    out = {}
    for m in items:
        key = str(m.get("label") or m.get("key") or "").strip().lower().replace("_", " ")
        score = num(m.get("score"))
        if key and score is not None:
            out[key] = score
    return out


def flag_reason(score: Optional[float], stored: Optional[str], derived: Optional[str]):
    if stored or derived:
        return stored or derived
    if score is not None and score < LOW_SCORE:
        return f"Low call score ({round(score)})"
    return None


def participant_hash(client: Optional[str], analysis: dict) -> str:
    """Stable key for who the call was with. Empty when nobody identifiable is known."""
    people = sorted(
        {
            n
            for p in map(_dict, _list(_dict(analysis.get("meeting_summary")).get("participants")))
            if str(p.get("role") or "").lower() == "client"
            and (n := _norm(str(p.get("name") or "")))
            and not _GENERIC_CLIENT.match(n)
        }
    )
    name = _norm(client or "")
    key = name if name and not _GENERIC_CLIENT.match(name) else "|".join(people)
    return hashlib.sha1(key.encode()).hexdigest() if key else ""


def dedupe(calls: list[Activity]) -> list[Activity]:
    """Collapse one call recorded by several tools: same rep, start minute, and participants."""
    kept: dict[tuple, Activity] = {}
    # Prefer the copy a manager acted on, then the richest analysis.
    ranked = sorted(
        calls,
        key=lambda c: (not c.reviewed, c.evaluation_id is None, -len(c.skills), str(c.id)),
    )
    for c in ranked:
        minute = (c.started or c.at).replace(second=0, microsecond=0)
        kept.setdefault((c.rep_id, minute, c.participants or str(c.id)), c)
    return sorted(kept.values(), key=lambda c: c.at)


def _gradeable():
    meta = TrainingSession.session_metadata
    return (
        TrainingSession.status == "completed",
        func.coalesce(meta["evaluation_status"].astext, "gradeable").notin_(
            ("incomplete", "evaluation_unavailable")
        ),
    )


def load_activity(
    db: Session,
    members: list[Member],
    since: datetime,
    until: datetime,
    *,
    detail: bool = True,
    delivery: bool = False,
) -> list[Activity]:
    """Practice and deduplicated real calls for `members`, oldest first."""
    if not members:
        return []
    org_of = {m.id: m.org_id for m in members}
    names = {m.id: m.name for m in members}
    ids = list(org_of)
    T, S, C = TrainingSession, SessionScore, SessionReportCard
    meta = T.session_metadata
    at_col = func.coalesce(T.completed_at, T.started_at)
    cols = [
        T.id,
        T.user_id,
        at_col.label("at"),
        T.started_at,
        meta["mode"].astext.label("mode"),
        meta["scenario_id"].astext.label("scenario_id"),
        meta["prospect_name"].astext.label("prospect"),
        func.coalesce(S.overall_score, C.overall_score).label("score"),
    ]
    if detail:
        cols += [
            S.objection_handling_score.label("objection"),
            S.feedback["objections"]["details"].label("objections"),
            func.coalesce(meta["scenario_title"].astext, C.scenario_title).label("topic"),
            meta["module_title"].astext.label("module"),
            C.metrics_json.label("metrics"),
            C.growth_insights_json["skill_radar"].label("radar"),
        ]
    if delivery:
        m = S.feedback["metrics"]
        cols += [
            func.coalesce(T.duration_seconds, C.duration_seconds).label("duration"),
            m["user_word_count"].label("user_words"),
            m["total_words"].label("total_words"),
            C.filler_word_count.label("fillers"),
            C.talk_listen_ratio.label("ratio"),
            C.total_turns.label("turns"),
            S.tonality_score.label("tone"),
            C.growth_insights_json["vocal_speech"].label("vocal"),
        ]
    out: list[Activity] = []
    calls: list[Activity] = []
    for r in (
        db.query(*cols)
        .outerjoin(S, S.session_id == T.id)
        .outerjoin(C, C.session_id == T.id)
        .filter(T.user_id.in_(ids), *_gradeable(), at_col >= since, at_col <= until)
    ):
        real = r.mode == "uploaded_call"
        a = Activity(r.id, r.user_id, org_of[r.user_id], as_utc(r.at), num(r.score), real)
        a.scenario_id = r.scenario_id
        if detail:
            a.objections = _objections(r.objections)
            a.skills = skills_of(
                card_dims(r.metrics, r.radar),
                a.objections,
                f"{r.topic or ''} {r.module or ''}",
                a.score,
                num(r.objection),
            )
        if delivery:
            _practice_delivery(a, r)
        if real:
            if a.score is None:
                continue
            a.source, a.client, a.started = UPLOADED, r.prospect, as_utc(r.started_at)
            a.participants = participant_hash(r.prospect, {})
            a.flag = flag_reason(a.score, None, None)
            calls.append(a)
        else:
            out.append(a)

    U = UnifiedSession
    call_at = func.coalesce(U.started_at, U.created_at)
    rows = (
        db.query(
            U.id,
            U.sales_rep_id,
            U.organization_id,
            U.client_name,
            U.ai_analysis,
            U.flagged_for_1on1,
            U.provider,
            U.channel,
            call_at.label("at"),
            U.manager_score,
            U.manager_coaching_notes,
        )
        .filter(
            U.organization_id.in_(set(org_of.values())),
            U.sales_rep_id.in_(ids),
            U.state.in_((PENDING_REP_REVIEW, RELEASED_TO_ADMIN)),
            call_at >= since,
            call_at <= until,
        )
        .all()
    )
    rows = [
        r
        for r in rows
        if is_analyzed(r.ai_analysis) and org_of[r.sales_rep_id] == r.organization_id
    ]
    evals = {}
    if rows:
        evals = {
            e.session_id: e
            for e in optional(
                db,
                lambda: db.query(CallEvaluation)
                .filter(CallEvaluation.session_id.in_([r.id for r in rows]))
                .all(),
            )
        }
    for r in rows:
        an = r.ai_analysis
        dims = {k: float(v) for k, v in dimension_scores_from_analysis(an).items()}
        score = num(score_of(an))
        at = as_utc(r.at)
        ev = evals.get(r.id)
        coaching = _coaching(an)
        a = Activity(r.id, r.sales_rep_id, r.organization_id, at, score, True)
        a.captured, a.analysis, a.started, a.client = True, an, at, r.client_name
        a.source = source_label(r.provider, r.channel)
        a.outcome = outcome_of(an)
        a.participants = participant_hash(r.client_name, an)
        a.objections = _objections(_dict(coaching.get("objection_handling")).get("objections"))
        topics = " ".join(str(t) for t in _list(_dict(an.get("meeting_summary")).get("key_topics")))
        a.skills = skills_of(dims, a.objections, topics, score)
        call = Call(r.id, names[r.sales_rep_id], r.client_name, at, an, bool(r.flagged_for_1on1))
        stored = (ev.flag_reason or "Flagged for review") if ev and ev.flagged else None
        a.flag = flag_reason(score, stored, call_flag_reason(call))
        a.evaluation_id = ev.id if ev else None
        a.reviewed = bool(
            (ev and ev.reviewed_by_manager)
            or r.manager_score is not None
            or (r.manager_coaching_notes or "").strip()
        )
        calls.append(a)
    return sorted(out + dedupe(calls), key=lambda a: a.at)


def _practice_delivery(a: Activity, r) -> None:
    a.duration = num(r.duration) or None
    user, total = num(r.user_words), num(r.total_words)
    if user is not None and total:
        a.talk_pct = user / total * 100
    elif r.turns and num(r.ratio):
        a.talk_pct = num(r.ratio) * 100
    a.fillers = num(r.fillers) if r.turns else None
    tone = num(r.tone)
    if not tone:  # scoring stores 0 when it had nothing to measure
        tone = next(
            (
                num(v.get("score"))
                for v in map(_dict, _list(r.vocal))
                if v.get("category_key") == "warmth_tone"
            ),
            None,
        )
    a.tone = tone


def top_20(db: Session, activity: list[Activity], bucket: Callable[[Activity], date], min_reps=1):
    """{bucket: (80th percentile of per-rep average scores, reps)} computed in Postgres."""
    groups: dict[tuple[date, UUID], list[float]] = defaultdict(list)
    for a in activity:
        if a.score is not None:
            groups[(bucket(a), a.rep_id)].append(a.score)
    if not groups:
        return {}
    rows = db.execute(
        text(
            "SELECT b, PERCENTILE_CONT(0.8) WITHIN GROUP (ORDER BY s), COUNT(*) "
            "FROM unnest(CAST(:b AS date[]), CAST(:s AS float8[])) AS t(b, s) "
            "GROUP BY b HAVING COUNT(*) >= :n"
        ),
        {
            "b": [b for b, _ in groups],
            "s": [mean_or_none(v) for v in groups.values()],
            "n": min_reps,
        },
    )
    return {b: (float(p), int(n)) for b, p, n in rows}


# --- assignments and courses ---


@dataclass
class Assignment:
    id: UUID
    rep_id: UUID
    scenario_id: UUID
    title: str
    at: datetime
    due: datetime
    done: bool
    call_id: Optional[UUID] = None
    completed_at: Optional[datetime] = None
    score: Optional[float] = None


def load_assignments(db: Session, members: list[Member], since: datetime, until: datetime):
    """Generated roleplays assigned in the window, with the first run after assignment."""
    if not members:
        return []
    A, P = RoleplayAssignment, PlaygroundScenario
    rows = optional(
        db,
        lambda: db.query(A, P.title, P.brief["huddle_key"].astext)
        .join(P, P.id == A.scenario_id)
        .filter(
            A.rooftop_id.in_({m.org_id for m in members}),
            A.rep_id.in_([m.id for m in members]),
            A.created_at >= since,
            A.created_at <= until,
        )
        .order_by(A.created_at)
        .all(),
    )
    if not rows:
        return []
    T = TrainingSession
    sid = T.session_metadata["scenario_id"].astext
    at_col = func.coalesce(T.completed_at, T.started_at)
    runs: dict[tuple, list] = defaultdict(list)
    for s, uid, at, score in (
        db.query(
            sid,
            T.user_id,
            at_col,
            func.coalesce(SessionScore.overall_score, SessionReportCard.overall_score),
        )
        .outerjoin(SessionScore, SessionScore.session_id == T.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == T.id)
        .filter(
            T.user_id.in_({a.rep_id for a, _, _ in rows}),
            *_gradeable(),
            sid.in_({str(a.scenario_id) for a, _, _ in rows}),
            at_col >= since,
        )
        .order_by(at_col)
    ):
        runs[(s, uid)].append((as_utc(at), num(score)))
    out = []
    for a, title, key in rows:
        at = as_utc(a.created_at)
        item = Assignment(
            a.id,
            a.rep_id,
            a.scenario_id,
            title or "Roleplay",
            at,
            as_utc(a.due_date),
            a.status == "completed",
        )
        if key and key.startswith("call:"):
            try:
                item.call_id = UUID(key[5:])
            except ValueError:
                pass
        run = next((r for r in runs[(str(a.scenario_id), a.rep_id)] if r[0] >= at), None)
        if run:
            item.done, (item.completed_at, item.score) = True, run
        out.append(item)
    return out


def load_courses(db: Session, members: list[Member]):
    """({rep: [Course]}, enrollments) using the same completion rules as the Overview."""
    by_org: dict[UUID, list[UUID]] = defaultdict(list)
    for m in members:
        by_org[m.org_id].append(m.id)
    courses: dict[UUID, list[Course]] = {}
    enrollments: list[HatchEnrollment] = []
    # ponytail: a few queries per rooftop; batch across rooftops if groups get large.
    for org, ids in by_org.items():
        L = CourseLessonProgress
        started = frozenset(
            (u, c)
            for u, c in db.query(L.user_id, L.course_id)
            .filter(L.organization_id == org, L.user_id.in_(ids), L.status != "not_started")
            .distinct()
        )
        found, enr, _ = _load_courses(db, org, ids, started)
        courses.update(found)
        enrollments += enr
    return courses, enrollments


# --- change detection ---

_WATERMARK = """
SELECT concat_ws('|',
  (SELECT max(t.updated_at) FROM training_sessions t JOIN profiles p ON p.id = t.user_id
    WHERE p.organization_id = ANY(CAST(:o AS uuid[])) AND t.status = 'completed' {t}),
  (SELECT max(s.updated_at) FROM session_scores s JOIN training_sessions t ON t.id = s.session_id
    JOIN profiles p ON p.id = t.user_id WHERE p.organization_id = ANY(CAST(:o AS uuid[])) {t}),
  (SELECT max(c.generated_at) FROM session_report_cards c JOIN profiles p ON p.id = c.user_id
    WHERE p.organization_id = ANY(CAST(:o AS uuid[])) {c}),
  (SELECT max(u.updated_at) FROM unified_sessions u
    WHERE u.organization_id = ANY(CAST(:o AS uuid[])) {u}),
  (SELECT max(e.updated_at) FROM hatch_enrollments e
    WHERE e.organization_id = ANY(CAST(:o AS uuid[])) {e}),
  (SELECT max(m.updated_at) FROM agent_memory_entries m
    WHERE m.organization_id = ANY(CAST(:o AS uuid[])) AND m.memory_kind = 'crm_deals')
  {extra})
"""
_WATERMARK_EXTRA = """,
  (SELECT max(coalesce(v.reviewed_at, v.created_at)) FROM call_evaluations v
    WHERE v.rooftop_id = ANY(CAST(:o AS uuid[]))),
  (SELECT max(a.created_at) FROM roleplay_assignments a
    WHERE a.rooftop_id = ANY(CAST(:o AS uuid[])) {a})"""


def watermark(db: Session, org_ids: list[UUID], only: Optional[UUID] = None) -> str:
    """Changes whenever a roleplay, call, review, assignment, or CRM sync lands.

    Read from the database so writes from any worker or code path are seen.
    """
    cols = {
        "t": "t.user_id",
        "c": "c.user_id",
        "u": "u.sales_rep_id",
        "e": "e.user_id",
        "a": "a.rep_id",
    }
    f = {k: f"AND {c} = CAST(:me AS uuid)" if only else "" for k, c in cols.items()}
    params = {"o": [str(o) for o in org_ids], "me": str(only) if only else None}
    extra = _WATERMARK_EXTRA.format(a=f.pop("a"))

    def run(x):
        return [db.execute(text(_WATERMARK.format(extra=x, **f)), params).scalar()]

    return (optional(db, lambda: run(extra)) or run(""))[0] or ""


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
