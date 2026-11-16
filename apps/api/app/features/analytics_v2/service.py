"""Analytics v2 summary services — deterministic KPIs with role scoping."""

from __future__ import annotations

from datetime import date, datetime, time, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.analytics_v2.metrics import (
    DEFAULT_MIN_SAMPLE,
    DEFAULT_VOICE_HEALTHY_RANGES,
    HATCH_MODULE_COUNT,
    delta_pair,
    mean_or_none,
    null_if_insufficient,
    overall_pct,
    practice_hours,
    prior_window,
    score_improvement,
    suggest_granularity,
)
from app.features.analytics_v2.schemas import (
    AnalyticsMetaOut,
    HighlightOut,
    KpiOut,
    PrimaryTab,
    RepRowOut,
    RepTableOut,
    TabSummaryOut,
)
from app.features.analytics_v2.scope import AnalyticsScope, list_scoped_rep_ids, load_org
from app.features.analytics_v2.timezone_util import (
    org_timezone_name,
    resolve_hire_date,
    zone_for_org,
)
from app.features.auth.context import AuthContext
from app.models.analytics_rollups import AnalyticsVoiceSession
from app.models.call_capture import CapturedCall
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession


def _window_bounds_utc(start: date, end: date, org) -> tuple[datetime, datetime]:
    """Inclusive local days → UTC instant range using org timezone."""
    tz = zone_for_org(org)
    start_local = datetime.combine(start, time.min, tzinfo=tz)
    end_local = datetime.combine(end, time.max, tzinfo=tz)
    return start_local.astimezone(timezone.utc), end_local.astimezone(timezone.utc)


def build_meta(
    db: Session,
    auth: AuthContext,
    *,
    start: date,
    end: date,
) -> AnalyticsMetaOut:
    org = load_org(db, auth.org_id)
    return AnalyticsMetaOut(
        primary_tabs=["courses", "training-calls", "voice-delivery"],
        secondary_sections=["team", "crm", "onboarding"],
        default_tab="training-calls",
        min_sample=DEFAULT_MIN_SAMPLE,
        timezone=org_timezone_name(org),
        suggested_granularity=suggest_granularity(start, end),
        voice_healthy_ranges=dict(DEFAULT_VOICE_HEALTHY_RANGES),
        hatch_module_count=HATCH_MODULE_COUNT,
    )


def build_tab_summary(
    db: Session,
    auth: AuthContext,
    scope: AnalyticsScope,
    *,
    tab: PrimaryTab,
    start: date,
    end: date,
    granularity: Optional[str] = None,
    compare: bool = True,
) -> TabSummaryOut:
    org = load_org(db, auth.org_id)
    gran = granularity or suggest_granularity(start, end)
    if gran not in {"day", "week", "month"}:
        gran = suggest_granularity(start, end)

    if tab == "courses":
        kpis, highlights = _courses_kpis(db, scope, org, start, end, compare=compare)
        return TabSummaryOut(
            tab=tab,
            as_of=datetime.now(timezone.utc),
            timezone=org_timezone_name(org),
            range_start=start,
            range_end=end,
            granularity=gran,  # type: ignore[arg-type]
            scope_type=scope.scope_type,
            kpis=kpis,
            highlights=highlights,
        )

    if tab == "training-calls":
        kpis, highlights, gap_available = _training_calls_kpis(
            db, scope, org, start, end, compare=compare
        )
        return TabSummaryOut(
            tab=tab,
            as_of=datetime.now(timezone.utc),
            timezone=org_timezone_name(org),
            range_start=start,
            range_end=end,
            granularity=gran,  # type: ignore[arg-type]
            scope_type=scope.scope_type,
            kpis=kpis,
            highlights=highlights,
            call_capture_gap_available=gap_available,
        )

    # voice-delivery: KPIs null until analytics_voice_session populated (S4/S5)
    excluded = (
        db.query(func.count())
        .select_from(AnalyticsVoiceSession)
        .filter(
            AnalyticsVoiceSession.org_id == scope.org_id,
            AnalyticsVoiceSession.excluded_reason.isnot(None),
        )
        .scalar()
    )
    return TabSummaryOut(
        tab=tab,
        as_of=datetime.now(timezone.utc),
        timezone=org_timezone_name(org),
        range_start=start,
        range_end=end,
        granularity=gran,  # type: ignore[arg-type]
        scope_type=scope.scope_type,
        kpis=[
            KpiOut(
                key="wpm", label="Speaking pace", value=None, unit="wpm", n=0, higher_is_better=True
            ),
            KpiOut(
                key="fillers_per_min",
                label="Fillers / min",
                value=None,
                unit="/min",
                n=0,
                higher_is_better=False,
            ),
            KpiOut(
                key="talk_ratio_pct",
                label="Talk ratio",
                value=None,
                unit="%",
                n=0,
                higher_is_better=True,
            ),
            KpiOut(
                key="latency_median_s",
                label="Response latency",
                value=None,
                unit="s",
                n=0,
                higher_is_better=False,
            ),
            KpiOut(
                key="interruptions",
                label="Interruptions",
                value=None,
                n=0,
                higher_is_better=False,
            ),
            KpiOut(
                key="pitch_var_rel",
                label="Pitch variation",
                value=None,
                n=0,
                higher_is_better=True,
                sample_label="vs own baseline",
            ),
        ],
        highlights=[
            HighlightOut(
                id="voice-pipeline",
                text="Voice Delivery metrics appear after deterministic acoustics are stored per session.",
                value=None,
                filter_hint={},
            )
        ],
        excluded_sessions=int(excluded or 0),
        excluded_reason_summary=None,
    )


def build_rep_table(
    db: Session,
    scope: AnalyticsScope,
    *,
    tab: PrimaryTab,
    start: date,
    end: date,
    page: int = 1,
    page_size: int = 25,
    search: Optional[str] = None,
) -> RepTableOut:
    org = load_org(db, scope.org_id)
    rep_ids = list_scoped_rep_ids(db, scope)
    q = (
        db.query(Profile).filter(Profile.id.in_(rep_ids))
        if rep_ids
        else db.query(Profile).filter(False)
    )
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(func.coalesce(Profile.full_name, Profile.email).ilike(like))
    total = q.count()
    page = max(1, page)
    page_size = min(100, max(1, page_size))
    profiles = (
        q.order_by(func.coalesce(Profile.full_name, Profile.email).asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    start_utc, end_utc = _window_bounds_utc(start, end, org)
    rows: list[RepRowOut] = []
    for p in profiles:
        metrics: dict[str, Optional[float]] = {}
        if tab == "training-calls":
            sessions = (
                db.query(TrainingSession)
                .filter(
                    TrainingSession.user_id == p.id,
                    TrainingSession.status == "completed",
                    TrainingSession.completed_at >= start_utc,
                    TrainingSession.completed_at <= end_utc,
                )
                .all()
            )
            scores = []
            for s in sessions:
                sc = db.query(SessionScore).filter(SessionScore.session_id == s.id).first()
                if sc and sc.overall_score is not None:
                    scores.append(float(sc.overall_score))
            n = len(scores)
            metrics = {
                "sessions": float(len(sessions)) if sessions else None,
                "hours": practice_hours(sum(int(s.duration_seconds or 0) for s in sessions)),
                "avg_pct": null_if_insufficient(overall_pct(scores), n),
            }
        elif tab == "courses":
            completed = (
                db.query(func.count(HatchModuleProgress.id))
                .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
                .filter(
                    HatchEnrollment.user_id == p.id,
                    HatchEnrollment.organization_id == scope.org_id,
                    HatchModuleProgress.status == "completed",
                )
                .scalar()
            )
            metrics = {
                "modules_completed": float(completed or 0),
                "modules_of": float(HATCH_MODULE_COUNT),
            }
        enroll = (
            db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == p.id, HatchEnrollment.organization_id == scope.org_id
            )
            .order_by(HatchEnrollment.enrolled_at.asc())
            .first()
        )
        rows.append(
            RepRowOut(
                user_id=p.id,
                name=(p.full_name or p.email or "Rep").strip() or "Rep",
                hire_date=resolve_hire_date(
                    profile_hire_date=p.hire_date,
                    enrollment_enrolled_at=enroll.enrolled_at if enroll else None,
                    profile_created_at=p.created_at,
                ),
                metrics=metrics,
            )
        )
    return RepTableOut(rows=rows, total=total, page=page, page_size=page_size)


def _courses_kpis(
    db: Session, scope: AnalyticsScope, org, start: date, end: date, *, compare: bool
) -> tuple[list[KpiOut], list[HighlightOut]]:
    rep_ids = list_scoped_rep_ids(db, scope)
    if not rep_ids:
        empty = [
            KpiOut(key="completion_rate", label="Completion rate", value=None, unit="%", n=0),
            KpiOut(key="avg_modules", label="Avg modules completed", value=None, n=0),
            KpiOut(
                key="overdue", label="Overdue assignments", value=None, n=0, higher_is_better=False
            ),
        ]
        return empty, []

    # Assigned = enrollments not graduated; completed = graduated
    enrollments = (
        db.query(HatchEnrollment)
        .filter(
            HatchEnrollment.organization_id == scope.org_id,
            HatchEnrollment.user_id.in_(rep_ids),
        )
        .all()
    )
    assigned = len(enrollments)
    graduated = sum(1 for e in enrollments if e.status == "graduated" or e.graduated_at is not None)
    completion = (graduated / assigned * 100.0) if assigned else None

    # Modules completed per rep (lifetime curriculum progress via enrollments)
    module_counts: list[float] = []
    for uid in rep_ids:
        c = (
            db.query(func.count(HatchModuleProgress.id))
            .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
            .filter(
                HatchEnrollment.user_id == uid,
                HatchEnrollment.organization_id == scope.org_id,
                HatchModuleProgress.status == "completed",
            )
            .scalar()
        )
        module_counts.append(float(c or 0))
    avg_modules = mean_or_none(module_counts)
    n_reps = len(module_counts)

    now = datetime.now(timezone.utc)
    overdue = sum(
        1
        for e in enrollments
        if e.target_finish_at
        and e.target_finish_at < now
        and e.status != "graduated"
        and e.graduated_at is None
    )

    prior_completion = None
    if compare:
        # Completion rate is cumulative; delta uses graduated-in-window vs prior window.
        p_start, p_end = prior_window(start, end)
        p0, p1 = _window_bounds_utc(p_start, p_end, org)
        c0, c1 = _window_bounds_utc(start, end, org)
        grad_cur = sum(1 for e in enrollments if e.graduated_at and c0 <= e.graduated_at <= c1)
        grad_prior = sum(1 for e in enrollments if e.graduated_at and p0 <= e.graduated_at <= p1)
        # Store absolute graduated counts for delta when rate isn't period-native
        prior_completion = float(grad_prior)

    d_abs, d_pct = delta_pair(
        float(graduated) if assigned else None, prior_completion if compare else None
    )

    kpis = [
        KpiOut(
            key="completion_rate",
            label="Completion rate",
            value=completion,
            unit="%",
            n=assigned,
            sample_label=f"n = {assigned} assigned",
            delta_abs=d_abs,
            delta_pct=d_pct,
            higher_is_better=True,
        ),
        KpiOut(
            key="avg_modules",
            label="Avg modules completed",
            value=null_if_insufficient(avg_modules, n_reps),
            n=n_reps,
            sample_label=f"n = {n_reps} reps · of {HATCH_MODULE_COUNT}",
            higher_is_better=True,
        ),
        KpiOut(
            key="overdue",
            label="Overdue assignments",
            value=float(overdue),
            n=assigned,
            higher_is_better=False,
        ),
    ]
    highlights: list[HighlightOut] = []
    if overdue > 0:
        highlights.append(
            HighlightOut(
                id="overdue",
                text=f"{overdue} enrollment{'s' if overdue != 1 else ''} overdue",
                value=float(overdue),
                filter_hint={"status": "overdue"},
            )
        )
    return kpis, highlights[:3]


def _training_calls_kpis(
    db: Session, scope: AnalyticsScope, org, start: date, end: date, *, compare: bool
) -> tuple[list[KpiOut], list[HighlightOut], bool]:
    rep_ids = list_scoped_rep_ids(db, scope)
    start_utc, end_utc = _window_bounds_utc(start, end, org)

    sessions_q = db.query(TrainingSession).filter(
        TrainingSession.status == "completed",
        TrainingSession.completed_at >= start_utc,
        TrainingSession.completed_at <= end_utc,
    )
    if rep_ids:
        sessions_q = sessions_q.filter(TrainingSession.user_id.in_(rep_ids))
    else:
        sessions_q = sessions_q.filter(False)
    sessions = sessions_q.all()

    session_ids = [s.id for s in sessions]
    scores: list[float] = []
    if session_ids:
        score_rows = (
            db.query(SessionScore.overall_score)
            .filter(
                SessionScore.session_id.in_(session_ids),
                SessionScore.overall_score.isnot(None),
            )
            .all()
        )
        scores = [float(r[0]) for r in score_rows]

    n_scored = len(scores)
    avg = null_if_insufficient(overall_pct(scores), n_scored)
    hours = practice_hours(sum(int(s.duration_seconds or 0) for s in sessions))
    active_reps = len({s.user_id for s in sessions})
    roster = len(rep_ids)
    active_pct = (active_reps / roster * 100.0) if roster else None

    # Improvement: per-rep first 3 vs last 3 scored in window
    improvements: list[float] = []
    by_user: dict[UUID, list[tuple[datetime, float]]] = {}
    if session_ids:
        rows = (
            db.query(
                TrainingSession.user_id, TrainingSession.completed_at, SessionScore.overall_score
            )
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                TrainingSession.id.in_(session_ids),
                SessionScore.overall_score.isnot(None),
            )
            .all()
        )
        for uid, completed_at, score in rows:
            by_user.setdefault(uid, []).append((completed_at, float(score)))
    for uid, pairs in by_user.items():
        pairs.sort(key=lambda x: x[0] or datetime.min.replace(tzinfo=timezone.utc))
        vals = [p[1] for p in pairs]
        if len(vals) < 2:
            continue
        first = vals[:3]
        last = vals[-3:]
        imp = score_improvement(first, last)
        if imp is not None:
            improvements.append(imp)
    improvement = null_if_insufficient(mean_or_none(improvements), len(improvements))

    prior_avg = None
    if compare:
        p_start, p_end = prior_window(start, end)
        p0, p1 = _window_bounds_utc(p_start, p_end, org)
        prior_q = db.query(TrainingSession.id).filter(
            TrainingSession.status == "completed",
            TrainingSession.completed_at >= p0,
            TrainingSession.completed_at <= p1,
        )
        if rep_ids:
            prior_q = prior_q.filter(TrainingSession.user_id.in_(rep_ids))
        else:
            prior_q = prior_q.filter(False)
        prior_ids = [r[0] for r in prior_q.all()]
        if prior_ids:
            prior_scores = [
                float(r[0])
                for r in db.query(SessionScore.overall_score)
                .filter(
                    SessionScore.session_id.in_(prior_ids),
                    SessionScore.overall_score.isnot(None),
                )
                .all()
            ]
            prior_avg = null_if_insufficient(overall_pct(prior_scores), len(prior_scores))

    d_abs, d_pct = delta_pair(avg, prior_avg)

    gap_available = (
        db.query(CapturedCall.id)
        .filter(CapturedCall.organization_id == scope.org_id)
        .limit(1)
        .first()
        is not None
    )

    kpis = [
        KpiOut(
            key="sessions",
            label="Sessions completed",
            value=float(len(sessions)) if sessions else None,
            n=len(sessions),
            higher_is_better=True,
        ),
        KpiOut(
            key="practice_hours",
            label="Practice hours",
            value=hours,
            unit="h",
            n=len(sessions),
            higher_is_better=True,
        ),
        KpiOut(
            key="avg_overall",
            label="Avg overall %",
            value=avg,
            unit="%",
            n=n_scored,
            sample_label=f"n = {n_scored} sessions",
            delta_abs=d_abs,
            delta_pct=d_pct,
            higher_is_better=True,
        ),
        KpiOut(
            key="active_reps_pct",
            label="Active reps",
            value=active_pct,
            unit="%",
            n=roster,
            sample_label=f"{active_reps} of {roster}",
            higher_is_better=True,
        ),
        KpiOut(
            key="score_improvement",
            label="Score improvement",
            value=improvement,
            unit="pp",
            n=len(improvements),
            sample_label=f"n = {len(improvements)} reps",
            higher_is_better=True,
        ),
    ]
    if gap_available:
        kpis.append(
            KpiOut(
                key="real_vs_practice_gap",
                label="Real-call vs practice gap",
                value=None,
                n=0,
                sample_label="Available when Call Capture scores exist",
                higher_is_better=False,
            )
        )

    highlights: list[HighlightOut] = []
    if avg is not None and d_pct is not None and abs(d_pct) >= 5:
        direction = "rose" if d_pct > 0 else "fell"
        highlights.append(
            HighlightOut(
                id="score-delta",
                text=f"Avg overall % {direction} {abs(d_pct):.0f}% vs last period",
                value=d_pct,
                filter_hint={"compare": "prior"},
            )
        )
    if active_pct is not None and active_pct < 50 and roster >= DEFAULT_MIN_SAMPLE:
        highlights.append(
            HighlightOut(
                id="low-active",
                text=f"Only {active_pct:.0f}% of reps practiced in this period",
                value=active_pct,
                filter_hint={"status": "inactive"},
            )
        )
    return kpis, highlights[:3], gap_available
