"""Aggregations for each analytics tab, plus the short-lived cache in front of them."""

from __future__ import annotations

import hashlib
import re
import threading
import time
from collections import Counter, defaultdict
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from typing import Any, Callable, Iterable, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.call_capture.analysis.coaching_analytics import dimension_scores_from_analysis
from app.core.database import get_db_session
from app.enterprise.tenant import set_current_org_id
from app.features.analytics_v2.metrics import as_utc, mean_or_none
from app.features.analytics_v2.overview_kpis import (
    LMS_PASS_SCORE,
    SKILL_TARGET,
    Course,
    _coaching,
    _courses_as_of,
    _dict,
    _list,
    _ramp,
    call_flag_reason,
)
from app.features.call_review import service as review
from app.features.delivery_coaching.algorithms import _count_fillers
from app.features.morning_huddle import service as huddle
from app.features.morning_huddle.scenarios import call_spec
from app.models.call_capture import UnifiedSession
from app.models.company_dna import CompanyDna
from app.models.course_engine import CourseLessonProgress
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.pulse import StorePulseItem
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.session_transcripts import SessionTranscript
from app.models.training_sessions import TrainingSession

from . import crm
from . import schemas as s
from .data import (
    SKILLS,
    Activity,
    Assignment,
    Member,
    Scope,
    _gradeable,
    access,
    flag_reason,
    load_activity,
    load_assignments,
    load_courses,
    load_roster,
    num,
    objection_category,
    optional,
    resolve,
    top_20,
    utcnow,
    watermark,
)

CACHE_TTL = 30.0
CACHE_MAX = 256
CURVE_DAYS = 30
LIFT_DAYS = 30
MIN_PEER_REPS = 3  # fewer and a "benchmark" would expose one colleague's score
MAX_TRANSCRIPTS = 20
MAX_ANNOTATIONS = 8
HATCH_DEFAULT_PASS = 65  # same default the certification notice uses
_PROMO = re.compile(r"rebate|incentive|promo|pricing|price|special|offer|discount|spiff", re.I)
_LMS_LESSON = re.compile(r"^lms\.m(\d+)\.")
_KNOWN_OUTCOMES = ("won", "lost", "advanced", "stalled")

# --- cache ---

_cache: dict[tuple, tuple[float, Any]] = {}
_lock = threading.Lock()


def invalidate(org_id: Optional[UUID] = None) -> None:
    with _lock:
        for key in [k for k in _cache if org_id is None or org_id in k[0]]:
            del _cache[key]


def _cached(auth, f: s.AnalyticsFilters, name: str, build: Callable, *args):
    with get_db_session() as db:
        scope = resolve(db, auth, f)
        only = scope.viewer_id if scope.viewer == "rep" else None
        mark = watermark(db, scope.selected, only)
        # The roster and viewer are part of the key so one audience never reads another's.
        raw = repr(
            (
                name,
                args,
                f.model_dump_json(),
                scope.period.start,
                scope.viewer,
                scope.can_assign,
                sorted(map(str, scope.ids)),
                mark,
            )
        )
        key = (tuple(sorted(scope.selected, key=str)), hashlib.sha256(raw.encode()).hexdigest())
        now = time.monotonic()
        with _lock:
            hit = _cache.get(key)
            if hit and hit[0] > now:
                return hit[1]
        value = build(db, scope, *args)
    with _lock:
        for k in [k for k, (exp, _) in _cache.items() if exp <= now]:
            del _cache[k]
        while len(_cache) >= CACHE_MAX:
            del _cache[next(iter(_cache))]
        _cache[key] = (now + CACHE_TTL, value)
    return value


# --- helpers ---


def r1(v: Optional[float]) -> Optional[float]:
    return None if v is None else round(float(v), 1)


def avg(values: Iterable[Optional[float]]) -> Optional[float]:
    return r1(mean_or_none([v for v in values if v is not None]))


def pct(part: float, whole: float) -> Optional[float]:
    return r1(part / whole * 100) if whole else None


def diff(a: Optional[float], b: Optional[float]) -> Optional[float]:
    return None if a is None or b is None else r1(a - b)


def scores(items: Iterable[Activity], real: Optional[bool] = None) -> list[float]:
    return [a.score for a in items if a.score is not None and (real is None or a.real == real)]


def by_rep(items: Iterable) -> dict[UUID, list]:
    out: dict[UUID, list] = defaultdict(list)
    for i in items:
        out[i.rep_id].append(i)
    return out


def by_bucket(scope: Scope, items: Iterable[Activity]) -> dict[date, list[Activity]]:
    out: dict[date, list[Activity]] = defaultdict(list)
    for a in items:
        out[scope.bucket(scope.day(a.at))].append(a)
    return out


def practice_counts(items: Iterable[Activity]) -> Counter:
    return Counter(a.rep_id for a in items if not a.real)


def skill_gap(items: Iterable[Activity]) -> Optional[str]:
    values: dict[str, list[float]] = defaultdict(list)
    for a in items:
        for k, v in a.skills.items():
            values[k].append(v)
    if not values:
        return None
    key, mean = min(((k, mean_or_none(v)) for k, v in values.items()), key=lambda kv: kv[1])
    return SKILLS[key] if mean < SKILL_TARGET else None


def meta(scope: Scope, n: int) -> s.MetaOut:
    return s.MetaOut(
        sample_size=n,
        start_date=scope.period.start_date,
        end_date=scope.period.end_date,
        granularity=scope.granularity,
        generated_at=utcnow(),
        practice_goal=scope.period.practice_goal,
        score_target=SKILL_TARGET,
    )


def shown(scope: Scope, items: Iterable[Activity]) -> list[Activity]:
    return [a for a in items if scope.allows(a.real)]


def audit(items: Iterable[Activity], assigned: list[Assignment]) -> dict[str, int]:
    calls = [a for a in items if a.captured]
    return dict(
        reviewed_calls=sum(a.reviewed for a in calls),
        auto_roleplays_assigned=len(assigned),
        auto_roleplays_completed=sum(a.done for a in assigned),
        unreviewed_flagged_calls=sum(bool(a.flag) and not a.reviewed for a in calls),
    )


def filter_options(auth, rooftop_id: Optional[UUID]) -> s.FilterOptionsOut:
    with get_db_session() as db:
        scope = resolve(db, auth, s.AnalyticsFilters(rooftop_id=rooftop_id))
        connected, pullable = crm.connected_orgs(db, scope.selected)
    roles = {m.role.lower(): m.role for m in scope.roster}
    return s.FilterOptionsOut(
        viewer=scope.viewer,
        rooftops=[s.RooftopOut(id=r.id, name=r.name) for r in scope.rooftops],
        roles=sorted(roles.values(), key=str.lower),
        crm_connected=bool(connected),
        can_sync_crm=bool(pullable) and scope.can_assign,
    )


# --- revenue activation ---


@dataclass
class Outcome:
    rep_id: UUID
    day: date
    result: str  # won | lost | open
    reached: int
    decided: bool
    amount: Optional[float] = None


def deal_outcomes(deals: list[crm.Deal]) -> list[Outcome]:
    return [
        Outcome(d.rep_id, d.day, d.outcome, d.reached, d.outcome != "open", d.amount)
        for d in deals
        if d.rep_id and d.day
    ]


def call_outcomes(scope: Scope, items: Iterable[Activity]) -> list[Outcome]:
    """Call outcomes stand in for deals. Every known outcome counts toward the close rate."""
    return [
        Outcome(
            a.rep_id,
            scope.day(a.at),
            a.outcome if a.outcome in ("won", "lost") else "open",
            {"won": 3, "advanced": 1}.get(a.outcome, 0),
            True,
        )
        for a in items
        if a.real and a.outcome in _KNOWN_OUTCOMES
    ]


def win_rate(items: Iterable[Outcome]) -> tuple[Optional[float], int]:
    decided = [o for o in items if o.decided]
    return pct(sum(o.result == "won" for o in decided), len(decided)), len(decided)


def lift(items: list[Outcome], coached: set[UUID]) -> tuple[Optional[float], int]:
    hi, n_hi = win_rate(o for o in items if o.rep_id in coached)
    lo, n_lo = win_rate(o for o in items if o.rep_id not in coached)
    return diff(hi, lo), n_hi + n_lo


def pipeline(items: list[Outcome], coached: set[UUID], money: bool) -> tuple[Optional[float], int]:
    live = [o for o in items if o.result != "lost"]
    if not live:
        return None, 0
    mine = [o for o in live if o.rep_id in coached]
    total = sum(o.amount or 0 for o in mine) if money else len(mine)
    return round(float(total), 2), len(live)


def gap(items: list[Activity]) -> tuple[Optional[float], int]:
    p, c = scores(items, False), scores(items, True)
    return diff(avg(p), avg(c)), len(p) + len(c)


def kpi(value, prior, n, unit, reason) -> s.KpiOut:
    if value is None:
        return s.KpiOut(unit=unit, sample_size=n, empty_reason=reason)
    return s.KpiOut(value=value, delta=diff(value, prior), unit=unit, sample_size=n)


def ramp_days(courses: dict[UUID, list[Course]], starts: dict) -> list[tuple[datetime, float]]:
    """(certified at, days from Hatch start) for each rep's first certification."""
    out = []
    for uid, cs in courses.items():
        pool = [c for c in cs if c.onboarding] or cs
        done = sorted((c for c in pool if c.completed_at), key=lambda c: c.completed_at)
        for c in done:
            start = starts.get((uid, c.course_id)) or c.assigned_at
            if start and c.completed_at >= start:
                out.append((c.completed_at, (c.completed_at - start).total_seconds() / 86400))
                break
    return out


def funnel(items: list[Outcome], coached: set[UUID], known: set[int]) -> list[s.FunnelStageOut]:
    if not items:
        return []
    out = []
    for i, stage in enumerate(crm.STAGES):
        if i not in known:
            out.append(s.FunnelStageOut(stage=stage))
            continue
        hit = [o for o in items if o.reached >= i]
        hi = sum(o.rep_id in coached for o in hit)
        out.append(
            s.FunnelStageOut(
                stage=stage,
                coached_cohort=hi,
                low_practice_cohort=len(hit) - hi,
                sample_size=len(items),
            )
        )
    return out


def _when(value: Any) -> Optional[datetime]:
    if isinstance(value, datetime):
        return as_utc(value)
    try:
        return as_utc(datetime.fromisoformat(str(value).replace("Z", "+00:00")))
    except ValueError:
        return None


def load_events(db: Session, scope: Scope, courses) -> list[tuple[datetime, s.AnnotationOut]]:
    p = scope.period
    events = []
    H = HatchCourse
    q = db.query(H.title, H.published_at).filter(
        H.organization_id.in_(scope.selected),
        H.status == "published",
        H.published_at >= p.start,
        H.published_at <= p.end,
    )
    if scope.filtered:
        q = q.filter(H.id.in_({c.course_id for cs in courses.values() for c in cs}))
    for title, at in q.order_by(H.published_at.desc()).limit(4):
        events.append(
            (
                as_utc(at),
                s.AnnotationOut(
                    type="course_launch",
                    label="Course launched",
                    description=f"“{title}” was published.",
                ),
            )
        )
    for built, files in db.query(CompanyDna.dna_built_at, CompanyDna.source_files).filter(
        CompanyDna.organization_id.in_(scope.selected)
    ):
        if built and scope.current(as_utc(built)):
            events.append(
                (
                    as_utc(built),
                    s.AnnotationOut(
                        type="company_dna",
                        label="Company DNA rebuilt",
                        description="Company DNA was rebuilt, which updates the context behind roleplays and coaching.",
                    ),
                )
            )
        for f in map(_dict, _list(files)):
            at, name = _when(f.get("added_at")), str(f.get("name") or "").strip()
            if at and name and scope.current(at) and _PROMO.search(name):
                events.append(
                    (
                        at,
                        s.AnnotationOut(
                            type="company_dna",
                            label="Pricing update",
                            description=f"“{name[:120]}” was added to Company DNA.",
                        ),
                    )
                )
    if scope.viewer != "rep":
        P = StorePulseItem
        for at, head, body in optional(
            db,
            lambda: db.query(P.computed_at, P.headline, P.summary)
            .filter(
                P.dealership_id.in_(scope.selected),
                P.category == "inventory_promo",
                P.removed_at.is_(None),
                P.computed_at >= p.start,
                P.computed_at <= p.end,
            )
            .order_by(P.computed_at.desc())
            .limit(3)
            .all(),
        ):
            events.append(
                (
                    as_utc(at),
                    s.AnnotationOut(type="promotion", label=head[:80], description=body[:300]),
                )
            )
    return events


def annotate(points: list[s.TimelinePointOut], events, scope: Scope) -> None:
    index = {pt.bucket: pt for pt in points}
    for at, note in sorted(events, key=lambda e: e[0], reverse=True)[: MAX_ANNOTATIONS - 3]:
        pt = index.get(scope.bucket(scope.day(at)))
        if pt and len(pt.event_annotations) < 2:
            pt.event_annotations.append(note)

    closed = [pt for pt in points if pt.units_closed is not None]
    total = sum(pt.units_closed for pt in closed)
    if total:
        top = max(closed, key=lambda pt: pt.units_closed)
        mean = total / len(closed)
        if top.units_closed >= 3 and top.units_closed >= 2 * mean:
            top.event_annotations.append(
                s.AnnotationOut(
                    type="crm_spike",
                    label="Closing spike",
                    description=f"{top.units_closed} closed in this {scope.granularity}, "
                    f"against an average of {mean:.1f} across the range.",
                )
            )
    for attr, name in (("avg_practice_score", "Practice"), ("avg_call_score", "Call")):
        series = [pt for pt in points if getattr(pt, attr) is not None]
        moves = [(getattr(b, attr) - getattr(a, attr), a, b) for a, b in zip(series, series[1:])]
        if not moves:
            continue
        move, a, b = max(moves, key=lambda m: abs(m[0]))
        if abs(move) >= 10:
            word = "rose" if move > 0 else "dropped"
            b.event_annotations.append(
                s.AnnotationOut(
                    type="score_shift",
                    label=f"{name} score {word}",
                    description=f"Average {name.lower()} score {word} from "
                    f"{getattr(a, attr):.0f} on {a.bucket:%b} {a.bucket.day} to {getattr(b, attr):.0f}.",
                )
            )


def build_revenue(db: Session, scope: Scope) -> s.RevenueActivationOut:
    p = scope.period
    everything = load_activity(db, scope.members, p.prior_start, p.end, detail=False)
    now_all = [a for a in everything if scope.current(a.at)]
    then_all = [a for a in everything if scope.prior(a.at)]
    goal = p.practice_goal
    coached = {u for u, n in practice_counts(now_all).items() if n >= goal}
    coached_before = {u for u, n in practice_counts(then_all).items() if n >= goal}

    connected, _ = crm.connected_orgs(db, scope.selected)
    members = scope.by_id
    all_deals = crm.load_deals(db, scope.selected)
    prior_day = p.start_date - timedelta(days=p.days)

    def in_now(d):
        return d is not None and p.start_date <= d <= p.end_date

    def in_then(d):
        return d is not None and prior_day <= d < p.start_date

    mine = [d for d in all_deals if d.rep_id in members and members[d.rep_id].org_id == d.org_id]
    deals_now = [d for d in (mine if scope.filtered else all_deals) if in_now(d.day)]
    attributed = sum(d.rep_id in members for d in deals_now)
    mapped = deal_outcomes(mine)
    now_out = [o for o in mapped if in_now(o.day)]
    then_out = [o for o in mapped if in_then(o.day)]

    source: Optional[str] = "crm" if now_out else None
    known = {0, 3} | {d.explicit_stage for d in all_deals if d.explicit_stage}
    if 2 in known:
        known.add(1)
    if not source:
        now_out = call_outcomes(scope, now_all)
        then_out = call_outcomes(scope, then_all)
        source = "calls" if now_out else None
        known = {0, 1, 3}

    if not source and deals_now:
        source = "crm"
    if source == "crm":
        closed = [(d.day, d.amount) for d in deals_now if d.outcome == "won"]
    else:
        closed = [(o.day, None) for o in now_out if o.result == "won"]
    money = any(amt for _, amt in closed)

    no_crm = "no_deals" if connected or all_deals else "no_crm"
    if deals_now and not attributed:
        no_crm = "no_attributed_deals"

    g, g_n = gap(now_all)
    g_prev, _ = gap(then_all)
    g_reason = "no_calls" if scores(now_all, False) else "no_practice"

    crm_now = [o for o in mapped if in_now(o.day)]
    crm_then = [o for o in mapped if in_then(o.day)]
    pipe_money = any(o.amount for o in crm_now if o.result != "lost")
    pipe, pipe_n = pipeline(crm_now, coached, pipe_money)
    pipe_prev, _ = pipeline(crm_then, coached_before, pipe_money)
    pipe_reason = no_crm
    if pipe == 0:
        pipe, pipe_reason = None, "no_influenced_deals"

    courses, enrollments = load_courses(db, scope.members)
    starts = {(e.user_id, e.course_id): as_utc(e.started_at or e.enrolled_at) for e in enrollments}
    ramps = ramp_days(courses, starts)
    # Ramp is slow-moving, so it covers everyone certified up to the end of the range.
    ramp_now = [d for at, d in ramps if at <= p.end]
    ramp_prev = [d for at, d in ramps if at < p.start]

    lf, lf_n = lift(now_out, coached)
    lf_prev, _ = lift(then_out, coached_before)
    if not source:
        lf_reason = no_crm
    elif scope.viewer == "rep":
        lf_reason = "needs_team"
    else:
        lf_reason = "needs_cohorts"

    kpis = s.RevenueKpisOut(
        practice_to_live_gap=kpi(g, g_prev, g_n, "points", g_reason),
        pipeline_influenced=kpi(
            pipe, pipe_prev, pipe_n, "currency" if pipe_money else "deals", pipe_reason
        ),
        avg_ramp_days=kpi(
            avg(ramp_now), avg(ramp_prev), len(ramp_now), "days", "no_certifications"
        ),
        conversion_lift=kpi(lf, lf_prev, lf_n, "points", lf_reason),
    )

    visible = shown(scope, now_all)
    grouped = by_bucket(scope, visible)
    wins: dict[date, list] = defaultdict(list)
    for d, amt in closed:
        wins[scope.bucket(d)].append(amt)
    timeline = []
    if visible or source:
        for b in scope.buckets():
            items = grouped.get(b, [])
            timeline.append(
                s.TimelinePointOut(
                    bucket=b,
                    units_closed=len(wins[b]) if source else None,
                    revenue_closed=round(sum(a or 0 for a in wins[b]), 2) if money else None,
                    avg_practice_score=avg(scores(items, False)),
                    avg_call_score=avg(scores(items, True)),
                    sample_size=len(scores(items)),
                )
            )
        annotate(timeline, load_events(db, scope, courses), scope)

    counts = practice_counts(now_all)
    scatter = []
    for uid, items in by_rep(now_out).items():
        rate, n = win_rate(items)
        if rate is not None:
            scatter.append(
                s.CohortPointOut(
                    rep_id=uid,
                    name=members[uid].name,
                    practice_sessions=counts[uid],
                    close_rate=rate,
                    cohort="coached" if uid in coached else "low_practice",
                    sample_size=n,
                )
            )
    return s.RevenueActivationOut(
        meta=meta(scope, len(visible)),
        crm_connected=bool(connected),
        crm_deals=len(deals_now),
        crm_deals_attributed=attributed,
        outcome_source=source,
        kpis=kpis,
        timeline=timeline,
        conversion_funnel=funnel(now_out, coached, known),
        cohort_scatter=scatter,
    )


def crm_targets(auth, rooftop_id: Optional[UUID]) -> list[UUID]:
    with get_db_session() as db:
        scope = resolve(db, auth, s.AnalyticsFilters(rooftop_id=rooftop_id))
        if not scope.can_assign:
            raise PermissionError("Only managers can sync CRM deals")
        _, pullable = crm.connected_orgs(db, scope.selected)
    if not pullable:
        raise ValueError("Connect HubSpot or Salesforce to sync deals")
    return sorted(pullable, key=str)


async def sync_crm(orgs: list[UUID]) -> s.CrmSyncOut:
    from starlette.concurrency import run_in_threadpool

    from app.features.crm.deal_enrichment import pull_deals_for_org

    synced = attributed = 0
    for org in orgs:
        set_current_org_id(org)
        deals = await pull_deals_for_org(org, timeline_days=180, enrich=False)
        if not deals:
            continue
        keys = {f"{d.source}:{d.deal_id}" for d in deals}

        def count(org=org, keys=keys):
            with get_db_session() as db:
                return sum(d.rep_id is not None for d in crm.load_deals(db, [org]) if d.id in keys)

        synced += len(deals)
        attributed += await run_in_threadpool(count)
        invalidate(org)
    return s.CrmSyncOut(synced=synced, attributed=attributed)


# --- teams ---


def build_teams(db: Session, scope: Scope, group_by: Optional[str]) -> s.TeamsOut:
    p = scope.period
    group_by = group_by or ("rooftop" if len(scope.selected) > 1 else "role")
    items = load_activity(db, scope.members, p.start, p.end)
    visible = shown(scope, items)
    assigned = load_assignments(db, scope.members, p.start, p.end)
    counts = practice_counts(items)
    acts, work = by_rep(visible), by_rep(assigned)

    groups: dict[str, tuple[str, list[Member]]] = {}
    names = scope.names
    if group_by == "rooftop" and not scope.filtered:
        groups = {str(o): (names[o], []) for o in scope.selected}
    for m in scope.members:
        key, label = (
            (str(m.org_id), names[m.org_id]) if group_by == "rooftop" else (m.role.lower(), m.role)
        )
        groups.setdefault(key, (label, []))[1].append(m)

    rows = []
    for key, (label, ms) in groups.items():
        mine = [a for m in ms for a in acts.get(m.id, [])]
        stats = audit(mine, [a for m in ms for a in work.get(m.id, [])])
        flagged = [a for a in mine if a.captured and a.flag]
        rows.append(
            s.TeamRowOut(
                id=key,
                name=label,
                total_reps=len(ms),
                active_reps=sum(bool(acts.get(m.id)) for m in ms),
                goal_attainment_pct=pct(sum(counts[m.id] >= p.practice_goal for m in ms), len(ms)),
                avg_practice_score=avg(scores(mine, False)),
                avg_call_score=avg(scores(mine, True)),
                top_skill_gap=skill_gap(mine),
                manager_review_rate_pct=pct(sum(a.reviewed for a in flagged), len(flagged)),
                sparkline_points=[
                    s.SparkPointOut(ts=b, score=avg(v), sample_size=len(v))
                    for b, chunk in sorted(by_bucket(scope, mine).items())
                    if (v := scores(chunk))
                ],
                sample_size=len(scores(mine)),
                **stats,
            )
        )
    rows.sort(key=lambda r: (-(r.avg_practice_score or r.avg_call_score or -1), r.name.lower()))
    total = audit(visible, assigned)
    bench = {} if scope.viewer == "rep" else top_20(db, visible, lambda a: p.start_date, 2)
    top, n = bench.get(p.start_date, (None, 0))
    connected, _ = crm.connected_orgs(db, scope.selected)
    return s.TeamsOut(
        meta=meta(scope, len(visible)),
        group_by=group_by,
        rows=rows,
        coaching_audit=s.CoachingAuditOut(
            **total,
            sample_size=total["reviewed_calls"]
            + total["unreviewed_flagged_calls"]
            + total["auto_roleplays_assigned"],
        ),
        data_coverage=s.DataCoverageOut(
            total_calls=sum(a.real for a in visible),
            total_roleplays=sum(not a.real for a in visible),
            crm_connected=bool(connected),
        ),
        benchmark=s.StoreBenchmarkOut(
            avg_practice_score=avg(scores(visible, False)),
            avg_call_score=avg(scores(visible, True)),
            top_20_score=r1(top),
            sample_size=n,
        ),
    )


# --- reps ---


def _avatars(db: Session, ids: list[UUID]) -> dict[str, Optional[str]]:
    from app.features.settings.team_routes import _avatar_urls

    return _avatar_urls(db, ids)


def score_delta(items: list[Activity], end: datetime) -> Optional[float]:
    """Last 30 days against the 30 before, comparing like with like."""
    cut = end - timedelta(days=CURVE_DAYS)
    for real in (True, False):
        recent = scores((a for a in items if cut < a.at <= end), real)
        before = scores((a for a in items if cut - timedelta(days=CURVE_DAYS) < a.at <= cut), real)
        if recent and before:
            return diff(avg(recent), avg(before))
    return None


def rep_row(scope, m: Member, items, courses, avatar) -> s.RepRowOut:
    seen = shown(scope, items)
    now = [a for a in seen if scope.current(a.at)]
    cs = _courses_as_of(courses, scope.period.end)
    done, total = _ramp(cs)
    pool = [c for c in cs if c.onboarding] or cs
    progress = 100.0 if any(c.completed_at for c in pool) else pct(done, total)
    return s.RepRowOut(
        rep_id=m.id,
        full_name=m.name,
        avatar_url=avatar if avatar and avatar.startswith("https://") else None,
        role=m.role,
        rooftop_name=scope.names[m.org_id],
        hatch_progress_pct=progress,
        practice_sessions=sum(not a.real for a in now),
        avg_practice_score=avg(scores(now, False)),
        avg_call_score=avg(scores(now, True)),
        score_delta_30d=score_delta(seen, scope.period.end),
        top_skill_gap=skill_gap(now),
        sample_size=len(scores(now)),
    )


def _rep_since(scope: Scope) -> datetime:
    return min(scope.period.start, scope.period.end - timedelta(days=CURVE_DAYS * 2))


def build_reps(db: Session, scope: Scope) -> s.RepsOut:
    items = load_activity(db, scope.members, _rep_since(scope), scope.period.end)
    courses, _ = load_courses(db, scope.members)
    avatars = _avatars(db, scope.ids)
    acts = by_rep(items)
    rows = [
        rep_row(scope, m, acts.get(m.id, []), courses.get(m.id, []), avatars.get(str(m.id)))
        for m in scope.members
    ]
    rows.sort(key=lambda r: r.full_name.lower())
    n = sum(scope.current(a.at) for a in shown(scope, items))
    return s.RepsOut(meta=meta(scope, n), reps=rows)


def timed_lines(transcript: Any, analysis: dict, rep_name: str) -> list[dict]:
    """Transcript lines with start/end offsets in ms from the first timestamp."""
    chunks = [c for c in map(_dict, _list(transcript)) if review._text(c.get("text"), 1200)]
    lines = review.transcript_lines(chunks, analysis, rep_name)
    starts = [t for c in chunks if (t := num(c.get("start_ms"))) is not None]
    base = min(starts) if starts and min(starts) > 86_400_000 else 0
    for line, c in zip(lines, chunks):
        for k in ("start_ms", "end_ms"):
            t = num(c.get(k))
            line[k] = None if t is None else t - base
    return lines


def pace(turns: list[tuple[int, Optional[float], Optional[float]]]) -> Optional[float]:
    """Words per minute of the rep's own speaking time."""
    words = ms = 0.0
    for n, a, b in turns:
        if a is not None and b is not None and 500 <= b - a <= 180_000:
            words, ms = words + n, ms + (b - a)
    if ms < 10_000:
        return None
    wpm = words / (ms / 60_000)
    return wpm if 40 <= wpm <= 300 else None


def fill_delivery(db: Session, items: list[Activity], rep_name: str) -> None:
    recent = items[-MAX_TRANSCRIPTS:]
    practice = {a.id: a for a in recent if not a.captured}
    if practice:
        T = SessionTranscript
        turns: dict[UUID, list] = defaultdict(list)
        for sid, who, msg, md in db.query(
            T.session_id, T.speaker, T.message, T.transcript_metadata
        ).filter(T.session_id.in_(list(practice))):
            md = _dict(md)
            turns[sid].append(
                (who, msg or "", num(md.get("started_at_ms")), num(md.get("ended_at_ms")))
            )
        for sid, ts in turns.items():
            a = practice[sid]
            mine = [t for t in ts if t[0] == "user"]
            words = sum(len(t[1].split()) for t in mine)
            total = sum(len(t[1].split()) for t in ts)
            if not words:
                continue
            if a.talk_pct is None:
                a.talk_pct = words / total * 100
            if a.fillers is None:
                a.fillers = float(_count_fillers(" ".join(t[1] for t in mine).lower()))
            a.wpm = pace([(len(t[1].split()), t[2], t[3]) for t in mine])

    calls = {a.id: a for a in recent if a.captured}
    if not calls:
        return
    U = UnifiedSession
    for sid, raw, fixed, start, end in db.query(
        U.id, U.raw_transcript, U.corrected_transcript, U.started_at, U.ended_at
    ).filter(U.id.in_(list(calls))):
        a = calls[sid]
        # The corrected transcript strips fillers, so measure the raw one when it exists.
        lines = timed_lines(raw or fixed, a.analysis, rep_name)
        mine = [ln for ln in lines if ln["speaker"] == "rep"]
        if not mine or len(mine) == len(lines):
            continue  # can't tell the speakers apart
        words = sum(len(ln["text"].split()) for ln in mine)
        a.talk_pct = words / sum(len(ln["text"].split()) for ln in lines) * 100
        a.fillers = float(_count_fillers(" ".join(ln["text"] for ln in mine).lower()))
        a.wpm = pace([(len(ln["text"].split()), ln["start_ms"], ln["end_ms"]) for ln in mine])
        ends = [ln["end_ms"] for ln in lines if ln["end_ms"]]
        if ends:
            a.duration = max(ends) / 1000
        elif start and end and end > start:
            a.duration = (end - start).total_seconds()


def delivery(items: list[Activity]) -> s.DeliveryOut:
    rows = [
        (
            a.talk_pct,
            a.wpm,
            (
                a.fillers / (a.duration / 60)
                if a.fillers is not None and (a.duration or 0) >= 30
                else None
            ),
            a.tone,
        )
        for a in items
    ]
    cols = [avg(c) for c in zip(*rows)] or [None] * 4
    return s.DeliveryOut(
        talk_to_listen_ratio=cols[0],
        speaking_pace_wpm=cols[1],
        filler_words_per_min=cols[2],
        tone_score=cols[3],
        sample_size=sum(any(v is not None for v in r) for r in rows),
    )


def closed_loop(assigned: list[Assignment], calls: list[Activity], now: datetime):
    index = {c.id: c for c in calls if c.captured}
    out = []
    for w in reversed(assigned):
        c = index.get(w.call_id)
        if not c:
            continue
        after = next(
            (
                x
                for x in calls
                if w.completed_at and x.real and x.at > w.completed_at and x.score is not None
            ),
            None,
        )
        out.append(
            s.ClosedLoopOut(
                call_evaluation_id=c.id,
                call_at=c.at,
                client_name=c.client,
                flag_reason=c.flag,
                call_score=c.score,
                roleplay_assignment_id=w.id,
                roleplay_title=w.title,
                assigned_at=w.at,
                status="completed" if w.done else "overdue" if w.due < now else "assigned",
                completed_at=w.completed_at,
                completion_score=w.score,
                subsequent_call_score=after.score if after else None,
                subsequent_call_at=after.at if after else None,
            )
        )
    return out


def build_rep(db: Session, scope: Scope, rep_id: UUID) -> s.RepDetailOut:
    m = next((x for x in scope.roster if x.id == rep_id), None)
    if m is None:
        raise LookupError("Rep not found")
    p = scope.period
    assigned = [w for w in load_assignments(db, [m], p.start, p.end) if w.call_id]
    since, until = _rep_since(scope), p.end
    if assigned:
        # The source call can predate the range and the follow-up call can come after it.
        U = UnifiedSession
        first = (
            db.query(func.min(func.coalesce(U.started_at, U.created_at)))
            .filter(U.organization_id == m.org_id, U.id.in_([w.call_id for w in assigned]))
            .scalar()
        )
        since = min(since, as_utc(first)) if first else since
        until = max(until, utcnow())
    items = load_activity(db, [m], since, until, delivery=True)
    courses, _ = load_courses(db, [m])
    row = rep_row(scope, m, items, courses.get(m.id, []), _avatars(db, [m.id]).get(str(m.id)))
    now = [a for a in shown(scope, items) if scope.current(a.at)]

    c_end = p.end_date
    c_start = c_end - timedelta(days=CURVE_DAYS - 1)

    def week(a: Activity) -> date:
        # Rolling 7-day windows ending on the last day; single days are too sparse for one rep.
        return c_end - timedelta(days=(c_end - scope.day(a.at)).days // 7 * 7)

    def in_curve(a: Activity) -> bool:
        return c_start <= scope.day(a.at) <= c_end

    mine: dict[date, list[Activity]] = defaultdict(list)
    for a in shown(scope, items):
        if in_curve(a):
            mine[week(a)].append(a)
    bench = {}
    roof = next(r for r in scope.rooftops if r.id == m.org_id)
    if mine and (scope.viewer != "rep" or roof.compare):
        peers = load_roster(db, [m.org_id])
        floor = MIN_PEER_REPS if scope.viewer == "rep" else 2
        if len(peers) >= floor:
            peer_items = load_activity(
                db, peers, p.end - timedelta(days=CURVE_DAYS), p.end, detail=False
            )
            bench = top_20(db, [a for a in shown(scope, peer_items) if in_curve(a)], week, floor)
    curve = []
    if any(scores(v) for v in mine.values()):
        for i in reversed(range(5)):
            b = c_end - timedelta(days=7 * i)
            v = mine.get(b, [])
            curve.append(
                s.CurvePointOut(
                    bucket=b,
                    practice_score=avg(scores(v, False)),
                    real_call_score=avg(scores(v, True)),
                    store_top_20_benchmark=r1(bench[b][0]) if b in bench else None,
                    sample_size=len(scores(v)),
                )
            )

    radar = []
    for key, label in SKILLS.items():
        vals = [a.skills[key] for a in now if key in a.skills]
        radar.append(s.SkillOut(key=key, label=label, score=avg(vals), sample_size=len(vals)))
    fill_delivery(db, now, m.name)
    return s.RepDetailOut(
        meta=meta(scope, len(now)),
        rep=row,
        curve_start=c_start,
        curve_end=c_end,
        improvement_curve=curve,
        skill_radar=radar,
        delivery_metrics=delivery(now),
        closed_loop_history=closed_loop(assigned, items, utcnow()),
    )


# --- real calls ---


def objections(calls: list[Activity], deal_size: dict[UUID, float]) -> list[s.ObjectionOut]:
    mentions: Counter = Counter()
    judged: Counter = Counter()
    won: Counter = Counter()
    lost: dict[str, dict] = defaultdict(dict)
    for c in calls:
        for text, ok in c.objections:
            cat = objection_category(text)
            mentions[cat] += 1
            if ok is not None:
                judged[cat] += 1
                won[cat] += ok
            if c.outcome == "lost" and ok is not True:
                lost[cat][(c.rep_id, c.participants or c.id)] = deal_size.get(c.org_id)
    out = []
    for cat, n in sorted(mentions.items(), key=lambda kv: (kv[0] == "Other", -kv[1], kv[0])):
        sizes = list(lost[cat].values())
        out.append(
            s.ObjectionOut(
                category=cat,
                mention_count=n,
                recovery_rate_pct=pct(won[cat], judged[cat]),
                lost_deal_count=len(sizes),
                estimated_gross_risk=round(sum(sizes), 2) if sizes and all(sizes) else None,
                sample_size=judged[cat],
            )
        )
    return out[:8]


def _deal_sizes(db: Session, orgs: list[UUID]) -> dict[UUID, float]:
    amounts: dict[UUID, list[float]] = defaultdict(list)
    for d in crm.load_deals(db, orgs):
        if d.amount:
            amounts[d.org_id].append(d.amount)
    sizes = {o: mean_or_none(v) for o, v in amounts.items()}
    for o, v in db.query(CompanyDna.organization_id, CompanyDna.deal_size_avg).filter(
        CompanyDna.organization_id.in_(orgs), CompanyDna.deal_size_avg > 0
    ):
        sizes.setdefault(o, float(v))
    return sizes


def quote_of(c: Activity, lines: list[dict], fixes: Any) -> tuple[Optional[str], Optional[int]]:
    coaching = _coaching(c.analysis)
    moments = [_dict(m) for m in _list(coaching.get("key_moments"))]
    options = [(f.get("passage"), num(f.get("start_ms"))) for f in map(_dict, _list(fixes))]
    options += [(m.get("quote"), None) for m in moments if m.get("type") == "miss"]
    options += [
        (o.get("objection"), None)
        for o in map(_dict, _list(_dict(coaching.get("objection_handling")).get("objections")))
        if o.get("overcome") is False
    ]
    options += [(m.get("quote"), None) for m in moments if m.get("type") != "win"]
    fallback = None
    for raw, at in options:
        q = review._text(raw, 400)
        if not q:
            continue
        i = review._find_line(lines, q)
        if i is not None:
            at = lines[i]["start_ms"] if lines[i]["start_ms"] is not None else at
            q = lines[i]["text"][:400]
        if at is not None and 0 <= at < 86_400_000:
            return q, int(at // 1000)
        fallback = fallback or q
    return fallback, None


def _quotes(db: Session, calls: list[Activity], names) -> dict:
    out = {}
    found = review._transcripts(db, [c.id for c in calls if c.captured])
    for c in calls:
        if c.captured:
            t, fixes = found.get(c.id, ([], []))
            out[c.id] = quote_of(c, timed_lines(t, c.analysis, names[c.rep_id].name), fixes)
    uploaded = [c.id for c in calls if not c.captured]
    if uploaded:
        C = SessionReportCard
        for sid, fixes in db.query(C.session_id, C.transcript_corrections_json).filter(
            C.session_id.in_(uploaded)
        ):
            q = next(
                (
                    q
                    for f in map(_dict, _list(fixes))
                    if (q := review._text(f.get("user_said"), 400))
                ),
                None,
            )
            out[sid] = (q, None)
    return out


def build_calls(db: Session, scope: Scope, page: int, size: int) -> s.RealCallsOut:
    p = scope.period
    calls = []
    if scope.allows(True):
        calls = [a for a in load_activity(db, scope.members, p.start, p.end) if a.real]
    volume: dict[tuple[date, str], list[int]] = defaultdict(lambda: [0, 0])
    for c in calls:
        v = volume[(scope.bucket(scope.day(c.at)), c.source)]
        v[0] += 1
        v[1] += bool(c.flag)

    flagged = [c for c in reversed(calls) if c.flag and not c.reviewed]
    chunk, page = huddle.paginate(flagged, page, size)
    names = scope.by_id
    quotes = _quotes(db, chunk, names)
    assigned: dict[UUID, UUID] = {}
    for org in {c.org_id for c in chunk}:
        assigned.update(
            review._assigned(db, org, [c.id for c in chunk if c.org_id == org and c.captured])
        )
    sizes = _deal_sizes(db, scope.selected) if any(c.outcome == "lost" for c in calls) else {}
    return s.RealCallsOut(
        meta=meta(scope, len(calls)),
        channel_volume=[
            s.ChannelPointOut(
                bucket=b, source_tool=t, total_calls=n, flagged_calls=f, sample_size=n
            )
            for (b, t), (n, f) in sorted(volume.items())
        ],
        top_objections=objections(calls, sizes),
        whisper_impact=None,  # Live Call Whisper doesn't record anything yet
        flagged_feed=s.FlaggedFeedOut(
            items=[
                s.FlaggedCallOut(
                    call_evaluation_id=c.id,
                    rep_id=c.rep_id,
                    rep_name=names[c.rep_id].name,
                    client_name=c.client,
                    source_tool=c.source,
                    occurred_at=c.at,
                    overall_score=c.score,
                    flag_reason=c.flag,
                    quote=quotes.get(c.id, (None, None))[0],
                    quote_offset_seconds=quotes.get(c.id, (None, None))[1],
                    can_generate_roleplay=scope.can_assign and c.captured and c.id not in assigned,
                    assigned_scenario_id=assigned.get(c.id),
                    captured=c.captured,
                )
                for c in chunk
            ],
            page=page,
            page_size=size,
            total=len(flagged),
        ),
    )


def assign_roleplay(auth, call_id: UUID):
    """Same generator the call review page uses, on whichever rooftop owns the call."""
    with get_db_session() as db:
        viewer, orgs = access(db, auth)
        if viewer == "rep" or not auth.is_admin:
            raise PermissionError("Only managers can assign roleplays")
        org = (
            db.query(UnifiedSession.organization_id)
            .filter(
                UnifiedSession.id == call_id,
                UnifiedSession.organization_id.in_([o.id for o in orgs]),
            )
            .scalar()
        )
    if org is None:
        raise LookupError("Call not found")

    def pick(db, scope, reps, now):
        call, _ = review._one(db, scope, reps, call_id)
        if call.user_id not in reps:
            raise ValueError("This call doesn't belong to an active rep.")
        spec = call_spec(
            call_id,
            call.analysis,
            dimension_scores_from_analysis(call.analysis),
            huddle._dna(db, org),
        )
        reason = flag_reason(num(review.score_of(call.analysis)), None, call_flag_reason(call))
        reason = reason or "Flagged for review"
        return spec, [call.user_id], lambda _: huddle._mark_reviewed(db, scope, call, reason, now)

    set_current_org_id(org)
    result = huddle._run_assignment(replace(auth, org_id=org), None, "call_capture", pick)
    invalidate(org)
    return result


# --- courses ---


@dataclass
class Progress:
    started: bool = False
    tested_out: bool = False
    # kind -> pass/fail per attempt, oldest first
    attempts: Optional[dict[str, list[bool]]] = None

    def add(self, kind: str, passed: bool) -> None:
        self.started = True
        if self.attempts is None:
            self.attempts = {}
        self.attempts.setdefault(kind, []).append(passed)

    @property
    def retries(self) -> int:
        return sum(max(0, len(v) - 1) for v in (self.attempts or {}).values())


def _from_counter(n: Optional[int], passed: Optional[bool]) -> list[bool]:
    n = n or 0
    return [False] * (n - 1) + [bool(passed)] if n > 0 else []


def load_progress(db: Session, members, courses, enrollments) -> dict[tuple, Progress]:
    """{(rep, course, module key): Progress} from every place attempts are recorded."""
    out: dict[tuple, Progress] = defaultdict(Progress)
    enr = {e.id: (e.user_id, e.course_id) for e in enrollments}
    owner = {(u, m.key): c.course_id for u, cs in courses.items() for c in cs for m in c.modules}
    ids = [m.id for m in members]
    linked: set = set()
    if enr:
        M = HatchModuleProgress
        rows = (
            db.query(
                M.id,
                M.enrollment_id,
                M.module_id,
                M.status,
                M.started_at,
                M.placed_out,
                M.milestone_call_attempts,
                M.milestone_call_passed,
                M.assessment_quiz_attempts,
                M.assessment_quiz_passed,
            )
            .filter(M.enrollment_id.in_(list(enr)))
            .all()
        )
        keys = {r.id: (*enr[r.enrollment_id], str(r.module_id)) for r in rows}
        if keys:
            A, Q = HatchCallAttempt, HatchQuizAttempt
            for pid, ok, sid in (
                db.query(A.module_progress_id, A.passed, A.training_session_id)
                .filter(
                    A.module_progress_id.in_(list(keys)),
                    A.call_type == "milestone",
                    A.passed.isnot(None),
                )
                .order_by(A.created_at)
            ):
                out[keys[pid]].add("call", ok)
                linked.add(sid)
            for pid, ok in (
                db.query(Q.module_progress_id, Q.passed)
                .filter(
                    Q.module_progress_id.in_(list(keys)),
                    Q.quiz_type == "assessment",
                    Q.passed.isnot(None),
                )
                .order_by(Q.created_at)
            ):
                out[keys[pid]].add("quiz", ok)
        for r in rows:
            st = out[keys[r.id]]
            st.tested_out = bool(r.placed_out)
            st.started = (
                st.started or bool(r.started_at) or r.status in ("in_progress", "completed")
            )
            for kind, n, ok in (
                ("call", r.milestone_call_attempts, r.milestone_call_passed),
                ("quiz", r.assessment_quiz_attempts, r.assessment_quiz_passed),
            ):
                if kind not in (st.attempts or {}):
                    for v in _from_counter(n, ok):
                        st.add(kind, v)

    T = TrainingSession
    md = T.session_metadata
    at = func.coalesce(T.completed_at, T.started_at)
    for sid, uid, mode, mid, cid, idx, need, score in (
        db.query(
            T.id,
            T.user_id,
            md["mode"].astext,
            md["module_id"].astext,
            md["course_id"].astext,
            md["lms_module_index"].astext,
            func.coalesce(md["capstone_passing_score"].astext, md["passingScore"].astext),
            func.coalesce(SessionScore.overall_score, SessionReportCard.overall_score),
        )
        .outerjoin(SessionScore, SessionScore.session_id == T.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == T.id)
        .filter(
            T.user_id.in_(ids),
            *_gradeable(),
            md["mode"].astext.in_(("hatch_module_assessment", "lms_module_roleplay")),
        )
        .order_by(at)
    ):
        if score is None or sid in linked:
            continue
        if mode == "lms_module_roleplay":
            try:
                key = (uid, UUID(cid), str(int(idx)))
            except (TypeError, ValueError):
                continue
            out[key].add("roleplay", float(score) >= LMS_PASS_SCORE)
        elif (uid, mid) in owner:
            out[(uid, owner[(uid, mid)], mid)].add(
                "assessment", float(score) >= (num(need) or HATCH_DEFAULT_PASS)
            )

    lesson_mod = {
        (u, c.course_id, les): m.key
        for u, cs in courses.items()
        for c in cs
        for m in c.modules
        for les in m.lessons
    }
    if lesson_mod or any(m.label for cs in courses.values() for c in cs for m in c.modules):
        L = CourseLessonProgress
        for uid, cid, les in db.query(L.user_id, L.course_id, L.lesson_id).filter(
            L.organization_id.in_({m.org_id for m in members}),
            L.user_id.in_(ids),
            L.status != "not_started",
        ):
            hit = _LMS_LESSON.match(les)
            key = hit.group(1) if hit else lesson_mod.get((uid, cid, les))
            if key:
                out[(uid, cid, key)].started = True
    return out


def course_lift(done: list[tuple[UUID, Course]], calls: dict[UUID, list[Activity]]):
    """Average call score in the 30 days before starting and the 30 after finishing."""
    span = timedelta(days=LIFT_DAYS)
    pre, post, n = [], [], 0
    for uid, c in done:
        if not c.completed_at or not c.assigned_at:
            continue
        mine = calls.get(uid, [])
        a = scores(x for x in mine if c.assigned_at - span <= x.at < c.assigned_at)
        b = scores(x for x in mine if c.completed_at < x.at <= c.completed_at + span)
        if a and b:  # only reps with both sides, so the comparison is like for like
            pre.append(mean_or_none(a))
            post.append(mean_or_none(b))
            n += len(a) + len(b)
    return avg(pre), avg(post), n


def build_courses(db: Session, scope: Scope) -> s.CoursesOut:
    p = scope.period
    courses, enrollments = load_courses(db, scope.members)
    grouped: dict[UUID, list[tuple[UUID, Course]]] = defaultdict(list)
    for uid, cs in courses.items():
        for c in _courses_as_of(cs, p.end):
            # Courses in flight at any point in the range.
            if not c.completed_at or c.completed_at >= p.start:
                grouped[c.course_id].append((uid, c))
    if not grouped:
        return s.CoursesOut(meta=meta(scope, 0), courses=[], hatch_funnel=[])

    progress = load_progress(db, scope.members, courses, enrollments)
    finished = [
        (u, c) for rows in grouped.values() for u, c in rows if c.completed_at and c.assigned_at
    ]
    calls: dict[UUID, list[Activity]] = {}
    if finished:
        span = timedelta(days=LIFT_DAYS)
        who = {u for u, _ in finished}
        calls = by_rep(
            a
            for a in load_activity(
                db,
                [m for m in scope.members if m.id in who],
                min(c.assigned_at for _, c in finished) - span,
                max(c.completed_at for _, c in finished) + span,
                detail=False,
            )
            if a.real
        )

    rows, funnels = [], []
    for cid, entries in grouped.items():
        firsts, retries, tested = [], [], 0
        steps: dict[str, dict] = {}
        for uid, c in entries:
            for m in c.modules:
                st = progress.get((uid, cid, m.key)) or Progress()
                done = bool(m.passed_at or c.completed_at)
                tested += st.tested_out
                if st.attempts and not st.tested_out:
                    firsts += [v[0] for v in st.attempts.values()]
                    retries += [len(v) - 1 for v in st.attempts.values()]
                step = steps.setdefault(
                    m.key,
                    dict(
                        module=m.label or m.title or "Module",
                        assigned=0,
                        started=0,
                        completed=0,
                        retries=0,
                    ),
                )
                step["assigned"] += 1
                step["started"] += done or st.started
                step["completed"] += done
                step["retries"] += st.retries
        pre, post, n = course_lift(entries, calls)
        title = entries[0][1].title or "Untitled course"
        rows.append(
            s.CourseRowOut(
                course_id=cid,
                title=title,
                assigned_count=len(entries),
                completion_pct=pct(sum(bool(c.completed_at) for _, c in entries), len(entries)),
                first_try_pass_pct=pct(sum(firsts), len(firsts)),
                avg_retries=avg(retries),
                test_out_count=tested,
                pre_course_call_score=pre,
                post_course_call_score=post,
                lift_pts=diff(post, pre),
                lift_sample_size=n,
                sample_size=len(entries),
            )
        )
        if steps:
            funnels.append(
                (
                    not entries[0][1].onboarding,
                    -len(entries),
                    s.HatchFunnelOut(
                        course_id=cid,
                        title=title,
                        steps=[
                            s.HatchStepOut(step=i, sample_size=v["assigned"], **v)
                            for i, v in enumerate(steps.values(), 1)
                        ],
                    ),
                )
            )
    rows.sort(key=lambda r: (-r.assigned_count, r.title.lower()))
    funnels.sort(key=lambda f: (f[0], f[1], f[2].title.lower()))
    return s.CoursesOut(
        meta=meta(scope, sum(r.assigned_count for r in rows)),
        courses=rows,
        hatch_funnel=[f[2] for f in funnels],
    )


# --- entry points ---


def revenue(auth, f):
    return _cached(auth, f, "revenue", build_revenue)


def teams(auth, f, group_by=None):
    return _cached(auth, f, "teams", build_teams, group_by)


def reps(auth, f):
    return _cached(auth, f, "reps", build_reps)


def rep(auth, f, rep_id):
    return _cached(auth, f, "rep", build_rep, rep_id)


def calls(auth, f, page=1, size=10):
    return _cached(auth, f, "calls", build_calls, page, size)


def courses(auth, f):
    return _cached(auth, f, "courses", build_courses)


def watch_target(auth) -> tuple[list[UUID], Optional[UUID]]:
    with get_db_session() as db:
        viewer, orgs = access(db, auth)
        return [o.id for o in orgs], auth.user_id if viewer == "rep" else None


def watch_mark(orgs, only) -> str:
    with get_db_session() as db:
        return watermark(db, orgs, only)
