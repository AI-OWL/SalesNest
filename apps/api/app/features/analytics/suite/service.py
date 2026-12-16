"""Deterministic aggregations for analytics suite dashboards (no LLM)."""

from __future__ import annotations

import logging
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.auth.role_model import LEGACY_REP_ROLES
from app.features.dashboard import compute as hero_compute
from app.features.dashboard.data_access import get_crm_deals
from app.features.dashboard.types import DateRange
from app.features.onboarding_rag.company_information_service import org_company_health
from app.features.onboarding_rag.freshness_check import FreshnessFlag
from app.models.deal_feed import CredLedgerEntry, EntityFollow, FeedPost
from app.models.hatch_enrollments import HatchEnrollment
from app.models.personas import Persona
from app.models.practice_desk import (
    PracticeDeskAssignment,
    PracticeDeskAssignmentCompletion,
    PracticeDeskSession,
    RepGroupMember,
)
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .hire_pipeline import (
    FUNNEL_STAGES,
    RAMP_BENCHMARK_WEEKS,
    load_hire_progress,
    stage_conversions,
    stage_counts,
)
from .risk import compute_risk_status, score_band
from .schemas import (
    AssignmentRepOut,
    AssignmentRowOut,
    AssignmentsOut,
    ContentHealthFlaggedOut,
    ContentHealthOut,
    ContentHealthStateOut,
    EngagementOut,
    FunnelConversionOut,
    FunnelOut,
    FunnelStageOut,
    LocationComparisonOut,
    LocationRowOut,
    OutcomeProofOut,
    RampingHireOut,
    RampingOut,
    SkillGapCellOut,
    SkillGapRepOut,
    SkillGapsOut,
    TeamPerformanceOut,
    TeamRepRowOut,
    ThroughputArchetypeOut,
    ThroughputBusySlotOut,
    ThroughputOut,
)
from .window import prior_window

logger = logging.getLogger(__name__)

_REP_ROLES = tuple(LEGACY_REP_ROLES)
OUTCOME_MIN_SAMPLE = 15
SKILL_DIMENSIONS = [
    ("tonality", "Tonality"),
    ("pacing", "Pacing"),
    ("objection_handling", "Objection handling"),
    ("talk_listen_ratio", "Talk / listen"),
    ("overall", "Overall"),
]
SKILL_TARGET = 70.0

_FRESHNESS_TO_STATE = {
    FreshnessFlag.FRESH.value: "verified",
    FreshnessFlag.LIKELY_STALE.value: "likely",
    FreshnessFlag.MANUALLY_FLAGGED.value: "disputed",
    FreshnessFlag.UNKNOWN_AGE.value: "unknown",
}
_STATE_LABELS = {
    "verified": "Verified",
    "likely": "Likely",
    "disputed": "Disputed",
    "unknown": "Unknown",
}


def _aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _display_name(profile: Profile) -> str:
    full = (getattr(profile, "full_name", None) or "").strip()
    if full:
        return full
    first = (getattr(profile, "first_name", None) or "").strip()
    last = (getattr(profile, "last_name", None) or "").strip()
    joined = f"{first} {last}".strip()
    return joined or (getattr(profile, "email", None) or "Rep").strip() or "Rep"


def _rep_profiles(db: Session, org_id: UUID) -> list[Profile]:
    return (
        db.query(Profile)
        .filter(Profile.organization_id == org_id, func.lower(Profile.role).in_(_REP_ROLES))
        .all()
    )


def build_funnel(db: Session, org_id: UUID, window: DateRange, window_key: str) -> FunnelOut:
    hires = load_hire_progress(db, org_id, window, hired_in_window_only=True)
    if not hires:
        return FunnelOut(
            stages=[FunnelStageOut(key=k, label=lbl, count=0) for k, lbl in FUNNEL_STAGES],
            conversions=[],
            dropped_count=0,
            sample_size=0,
            empty_message="No new hires in this period. Funnel fills when hiring resumes.",
            window=window_key,
        )
    counts = stage_counts(hires)
    conversions = [
        FunnelConversionOut(from_key=a, to_key=b, pct=pct)
        for a, b, pct in stage_conversions(counts)
    ]
    return FunnelOut(
        stages=[FunnelStageOut(key=k, label=lbl, count=counts[k]) for k, lbl in FUNNEL_STAGES],
        conversions=conversions,
        dropped_count=sum(1 for h in hires if h.dropped),
        sample_size=len(hires),
        empty_message=None,
        window=window_key,
    )


def build_team_performance(
    db: Session, org_id: UUID, window: DateRange, window_key: str
) -> TeamPerformanceOut:
    profiles = _rep_profiles(db, org_id)
    if not profiles:
        return TeamPerformanceOut(
            reps=[],
            sample_size=0,
            empty_message="No team activity yet this period.",
            window=window_key,
        )

    prior = prior_window(window)
    user_ids = [p.id for p in profiles]

    # Average overall score in current vs prior window
    def _avg_scores(start: datetime, end: datetime) -> dict[UUID, float]:
        # Exclude incomplete / unavailable practice — never treat suppressed scores as performance.
        eval_status = func.coalesce(
            TrainingSession.session_metadata["evaluation_status"].astext, "gradeable"
        )
        rows = (
            db.query(TrainingSession.user_id, func.avg(SessionScore.overall_score))
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                TrainingSession.user_id.in_(user_ids),
                SessionScore.overall_score.isnot(None),
                SessionScore.created_at >= start,
                SessionScore.created_at <= end,
                eval_status.notin_(("incomplete", "evaluation_unavailable")),
            )
            .group_by(TrainingSession.user_id)
            .all()
        )
        return {uid: float(avg) for uid, avg in rows if avg is not None}

    cur_scores = _avg_scores(window.start_dt, window.end_dt)
    prior_scores = _avg_scores(prior.start_dt, prior.end_dt)

    last_active = dict(
        db.query(TrainingSession.user_id, func.max(TrainingSession.created_at))
        .filter(TrainingSession.user_id.in_(user_ids))
        .group_by(TrainingSession.user_id)
        .all()
    )

    enrollments = (
        db.query(HatchEnrollment)
        .filter(
            HatchEnrollment.organization_id == org_id,
            HatchEnrollment.user_id.in_(user_ids),
        )
        .all()
    )
    enroll_by_user: dict[UUID, HatchEnrollment] = {}
    for e in enrollments:
        prev = enroll_by_user.get(e.user_id)
        if prev is None or (
            e.enrolled_at and (not prev.enrolled_at or e.enrolled_at < prev.enrolled_at)
        ):
            enroll_by_user[e.user_id] = e

    # Pipeline $ from CRM snapshot deals when rep_id is present on samples
    pipeline_by_user: dict[UUID, float] = defaultdict(float)
    deals = get_crm_deals(db, org_id, window)
    # CrmDealRow has no user_id — leave pipeline null unless enrichment attaches it later.
    del deals

    now = datetime.now(timezone.utc)
    rows: list[TeamRepRowOut] = []
    activity_count = 0
    for profile in profiles:
        uid = profile.id
        score = cur_scores.get(uid)
        prior_score = prior_scores.get(uid)
        active_at = _aware(last_active.get(uid))
        if active_at and window.start_dt <= active_at <= window.end_dt:
            activity_count += 1
        enrollment = enroll_by_user.get(uid)
        graduated = bool(
            enrollment
            and (enrollment.graduated_at or (enrollment.status or "").lower() == "graduated")
        )
        hire_dt = None
        if enrollment:
            hire_dt = _aware(enrollment.enrolled_at) or _aware(profile.created_at)
        elif profile.created_at:
            hire_dt = _aware(profile.created_at)
        weeks_since = None
        if hire_dt:
            weeks_since = max(0.0, (now - hire_dt).total_seconds() / (7 * 86400))

        status = compute_risk_status(
            score=score,
            prior_score=prior_score,
            last_active_at=active_at,
            weeks_since_hire=weeks_since,
            graduated=graduated,
            now=now,
        )
        delta = None
        if score is not None and prior_score is not None and abs(prior_score) > 1e-9:
            delta = round(((score - prior_score) / abs(prior_score)) * 100.0, 1)

        rows.append(
            TeamRepRowOut(
                user_id=str(uid),
                name=_display_name(profile),
                status=status,
                score=round(score, 1) if score is not None else None,
                score_delta=delta,
                last_active_at=active_at,
                pipeline_amount=pipeline_by_user.get(uid),
                sample_size=1 if score is not None else 0,
            )
        )

    status_rank = {"at_risk": 0, "ramping": 1, "on_track": 2}
    rows.sort(key=lambda r: (status_rank.get(r.status, 9), r.name.lower()))

    if activity_count == 0 and not any(r.score is not None for r in rows):
        return TeamPerformanceOut(
            reps=[],
            sample_size=0,
            empty_message="No team activity yet this period.",
            window=window_key,
        )

    return TeamPerformanceOut(
        reps=rows,
        sample_size=len(rows),
        empty_message=None,
        window=window_key,
    )


def build_ramping(db: Session, org_id: UUID, window: DateRange, window_key: str) -> RampingOut:
    # Active ramping = hires still in progress (not limited to hired-in-window)
    active = [
        h
        for h in load_hire_progress(db, org_id, window, hired_in_window_only=False)
        if h.in_progress
    ]
    if not active:
        return RampingOut(
            trend=[],
            active_hires=[],
            sample_size=0,
            empty_message="No active ramping hires right now.",
            hidden=True,
            window=window_key,
        )

    series = hero_compute.compute_ramp_speed(db, org_id, org_id, window)
    prior = hero_compute.compute_ramp_speed(db, org_id, org_id, prior_window(window))
    trend = [
        {"date": p.date.isoformat(), "value": round(p.value, 2), "sample_size": p.sample_size}
        for p in series.points
        if p.sample_size > 0
    ]
    cur_vals = [p.value for p in series.points if p.sample_size > 0]
    prior_vals = [p.value for p in prior.points if p.sample_size > 0]
    avg_ramp = round(sum(cur_vals) / len(cur_vals), 2) if cur_vals else None
    avg_delta = None
    if cur_vals and prior_vals:
        prior_avg = sum(prior_vals) / len(prior_vals)
        if abs(prior_avg) > 1e-9:
            avg_delta = round(((avg_ramp - prior_avg) / abs(prior_avg)) * 100.0, 1)  # type: ignore[operator]

    hires_out = [
        RampingHireOut(
            user_id=str(h.user_id),
            name=h.name,
            weeks_elapsed=round(h.weeks_elapsed, 1),
            benchmark_weeks=RAMP_BENCHMARK_WEEKS,
            progress_pct=round(h.modules_pct * 100.0, 1),
            on_plan=h.weeks_elapsed <= RAMP_BENCHMARK_WEEKS or h.modules_pct >= 0.5,
        )
        for h in sorted(active, key=lambda x: -x.weeks_elapsed)
    ]

    return RampingOut(
        trend=trend,
        active_hires=hires_out,
        sample_size=len(hires_out),
        empty_message=None,
        hidden=False,
        window=window_key,
        avg_ramp_weeks=avg_ramp,
        avg_ramp_delta=avg_delta,
    )


def build_throughput(
    db: Session, org_id: UUID, window: DateRange, window_key: str
) -> ThroughputOut:
    profiles = _rep_profiles(db, org_id)
    user_ids = [p.id for p in profiles]
    if not user_ids:
        return ThroughputOut(
            sessions_started=0,
            sessions_completed=0,
            busy_hours=[],
            busy_days=[],
            archetypes=[],
            sample_size=0,
            empty_message="No practice activity recorded yet this period.",
            window=window_key,
        )

    sessions = (
        db.query(TrainingSession)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .all()
    )
    if not sessions:
        return ThroughputOut(
            sessions_started=0,
            sessions_completed=0,
            busy_hours=[],
            busy_days=[],
            archetypes=[],
            sample_size=0,
            empty_message="No practice activity recorded yet this period.",
            window=window_key,
        )

    started = len(sessions)
    completed = sum(1 for s in sessions if (s.status or "").lower() == "completed")
    completion_rate = round((completed / started) * 100.0, 1) if started else None

    prior = prior_window(window)
    prior_sessions = (
        db.query(TrainingSession)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.created_at >= prior.start_dt,
            TrainingSession.created_at <= prior.end_dt,
        )
        .all()
    )
    prior_started = len(prior_sessions)
    prior_completed = sum(1 for s in prior_sessions if (s.status or "").lower() == "completed")
    prior_rate = (prior_completed / prior_started * 100.0) if prior_started else None
    completion_delta = None
    if completion_rate is not None and prior_rate is not None and abs(prior_rate) > 1e-9:
        completion_delta = round(completion_rate - prior_rate, 1)

    active_reps = {s.user_id for s in sessions}
    weeks = max(1.0, window.days / 7.0)
    avg_per_rep_week = round(started / (len(active_reps) * weeks), 2) if active_reps else None

    hour_counts: Counter[int] = Counter()
    day_counts: Counter[str] = Counter()
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    for s in sessions:
        created = _aware(s.created_at)
        if created is None:
            continue
        hour_counts[created.hour] += 1
        day_counts[day_names[created.weekday()]] += 1

    busy_hours = [
        ThroughputBusySlotOut(label=f"{h:02d}:00", count=c) for h, c in hour_counts.most_common(6)
    ]
    busy_days = [
        ThroughputBusySlotOut(label=d, count=day_counts[d]) for d in day_names if day_counts.get(d)
    ]
    busy_days.sort(key=lambda x: -x.count)

    persona_ids = [s.persona_id for s in sessions if s.persona_id]
    persona_names: dict[UUID, str] = {}
    if persona_ids:
        for p in db.query(Persona).filter(Persona.id.in_(persona_ids)).all():
            persona_names[p.id] = (p.name or "Persona").strip() or "Persona"

    archetype_counts: Counter[str] = Counter()
    for s in sessions:
        if s.persona_id and s.persona_id in persona_names:
            archetype_counts[persona_names[s.persona_id]] += 1
        else:
            archetype_counts["unspecified"] += 1

    archetypes = [
        ThroughputArchetypeOut(name=name, count=count)
        for name, count in archetype_counts.most_common(12)
    ]
    least = min(archetype_counts.items(), key=lambda kv: kv[1])[0] if archetype_counts else None

    return ThroughputOut(
        sessions_started=started,
        sessions_completed=completed,
        completion_rate_pct=completion_rate,
        avg_sessions_per_active_rep_per_week=avg_per_rep_week,
        busy_hours=busy_hours,
        busy_days=busy_days,
        archetypes=archetypes,
        least_used_archetype=least,
        sample_size=started,
        empty_message=None,
        window=window_key,
        completion_delta=completion_delta,
    )


def build_skill_gaps(db: Session, org_id: UUID, window: DateRange, window_key: str) -> SkillGapsOut:
    profiles = {p.id: p for p in _rep_profiles(db, org_id)}
    if not profiles:
        return SkillGapsOut(
            dimensions=[],
            per_rep=[],
            heatmap=[],
            sample_size=0,
            empty_message="Not enough scored sessions yet to identify patterns.",
            window=window_key,
        )

    rows = (
        db.query(SessionScore, TrainingSession)
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(
            TrainingSession.user_id.in_(list(profiles.keys())),
            SessionScore.created_at >= window.start_dt,
            SessionScore.created_at <= window.end_dt,
        )
        .all()
    )
    if len(rows) < 3:
        return SkillGapsOut(
            dimensions=[],
            per_rep=[],
            heatmap=[],
            sample_size=len(rows),
            empty_message="Not enough scored sessions yet to identify patterns.",
            window=window_key,
        )

    # Average per user per dimension
    sums: dict[UUID, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    for score, session in rows:
        uid = session.user_id
        mapping = {
            "tonality": score.tonality_score,
            "pacing": score.pacing_score,
            "objection_handling": score.objection_handling_score,
            "talk_listen_ratio": score.talk_listen_ratio,
            "overall": score.overall_score,
        }
        for key, val in mapping.items():
            if val is not None:
                # talk_listen_ratio is a ratio; normalize to 0-100-ish band for banding
                v = float(val)
                if key == "talk_listen_ratio":
                    # Ideal ~1.0; map distance into a pseudo-score
                    v = max(0.0, 100.0 - abs(v - 1.0) * 40.0)
                sums[uid][key].append(v)

    dim_below: dict[str, int] = {k: 0 for k, _ in SKILL_DIMENSIONS}
    dim_total: dict[str, int] = {k: 0 for k, _ in SKILL_DIMENSIONS}
    per_rep: list[SkillGapRepOut] = []
    heatmap: list[SkillGapCellOut] = []

    for uid, dims in sums.items():
        profile = profiles.get(uid)
        if not profile:
            continue
        name = _display_name(profile)
        weakest_key = None
        weakest_score = None
        for key, _label in SKILL_DIMENSIONS:
            vals = dims.get(key) or []
            if not vals:
                heatmap.append(
                    SkillGapCellOut(
                        user_id=str(uid), name=name, dimension=key, score=None, band="none"
                    )
                )
                continue
            avg = sum(vals) / len(vals)
            dim_total[key] += 1
            if avg < SKILL_TARGET:
                dim_below[key] += 1
            heatmap.append(
                SkillGapCellOut(
                    user_id=str(uid),
                    name=name,
                    dimension=key,
                    score=round(avg, 1),
                    band=score_band(avg, target=SKILL_TARGET),
                )
            )
            if weakest_score is None or avg < weakest_score:
                weakest_score = avg
                weakest_key = key
        if weakest_key:
            per_rep.append(
                SkillGapRepOut(
                    user_id=str(uid),
                    name=name,
                    weakest_dimension=weakest_key,
                    score=round(weakest_score, 1) if weakest_score is not None else None,
                )
            )

    dimensions = []
    team_weakest = None
    worst_pct = -1.0
    for key, label in SKILL_DIMENSIONS:
        total = dim_total[key]
        below = dim_below[key]
        pct = (below / total * 100.0) if total else None
        dimensions.append(
            {
                "key": key,
                "label": label,
                "below_target_count": below,
                "rep_count": total,
                "below_target_pct": round(pct, 1) if pct is not None else None,
            }
        )
        if pct is not None and pct > worst_pct:
            worst_pct = pct
            team_weakest = key

    per_rep.sort(key=lambda r: (r.score is None, r.score if r.score is not None else 0))

    return SkillGapsOut(
        team_weakest_dimension=team_weakest,
        dimensions=dimensions,
        per_rep=per_rep,
        heatmap=heatmap,
        sample_size=len(rows),
        empty_message=None,
        window=window_key,
    )


def build_outcome_proof(
    db: Session, org_id: UUID, window: DateRange, window_key: str
) -> OutcomeProofOut:
    """
    Compare close rates for deals with preceding practice vs without.
    Uses CRM enrichment samples when they include practice_before / linked fields;
    otherwise returns not-ready empty state (never invents percentages).
    """
    deals = get_crm_deals(db, org_id, window)
    # Enrichment deals rarely include practice linkage — scan raw snapshot for flags.
    from app.features.dashboard.data_access import _crm_snapshot  # type: ignore

    crm = _crm_snapshot(db, org_id)
    samples = crm.get("deals_sample") or crm.get("deals") or []
    if not isinstance(samples, list):
        samples = []

    practiced_closed: list[bool] = []
    no_practice_closed: list[bool] = []
    for raw in samples:
        if not isinstance(raw, dict):
            continue
        outcome = str(raw.get("outcome") or raw.get("status") or "").lower()
        if outcome in {"closedwon", "closed_won", "closed-won"}:
            outcome = "won"
        elif outcome in {"closedlost", "closed_lost", "closed-lost"}:
            outcome = "lost"
        if outcome not in {"won", "lost"}:
            continue
        practiced = raw.get("practice_before_call")
        if practiced is None:
            practiced = raw.get("had_practice_before")
        if practiced is None:
            # No linkage available on this deal — skip (do not guess).
            continue
        bucket = practiced_closed if bool(practiced) else no_practice_closed
        bucket.append(outcome == "won")

    # Fallback: if no explicit linkage, we cannot show a comparison.
    if not practiced_closed and not no_practice_closed:
        return OutcomeProofOut(
            practiced_sample_size=0,
            no_practice_sample_size=0,
            min_sample_size=OUTCOME_MIN_SAMPLE,
            ready=False,
            empty_message="Still gathering enough data to show this comparison reliably.",
            window=window_key,
        )

    p_n = len(practiced_closed)
    n_n = len(no_practice_closed)
    ready = p_n >= OUTCOME_MIN_SAMPLE and n_n >= OUTCOME_MIN_SAMPLE
    if not ready:
        return OutcomeProofOut(
            practiced_sample_size=p_n,
            no_practice_sample_size=n_n,
            min_sample_size=OUTCOME_MIN_SAMPLE,
            ready=False,
            empty_message="Still gathering enough data to show this comparison reliably.",
            window=window_key,
        )

    return OutcomeProofOut(
        practiced_close_rate_pct=round(sum(practiced_closed) / p_n * 100.0, 1),
        no_practice_close_rate_pct=round(sum(no_practice_closed) / n_n * 100.0, 1),
        practiced_sample_size=p_n,
        no_practice_sample_size=n_n,
        min_sample_size=OUTCOME_MIN_SAMPLE,
        ready=True,
        empty_message=None,
        window=window_key,
    )


def build_engagement(
    db: Session, org_id: UUID, window: DateRange, window_key: str
) -> EngagementOut:
    posts = (
        db.query(FeedPost)
        .filter(
            FeedPost.dealership_id == org_id,
            FeedPost.is_deleted.is_(False),
            FeedPost.created_at >= window.start_dt,
            FeedPost.created_at <= window.end_dt,
        )
        .all()
    )
    if not posts:
        return EngagementOut(
            drops_posted=0,
            cred_awarded=0,
            follow_edges=0,
            sample_size=0,
            empty_message="No Floor activity yet this period.",
            window=window_key,
        )

    prior = prior_window(window)
    prior_count = (
        db.query(func.count(FeedPost.id))
        .filter(
            FeedPost.dealership_id == org_id,
            FeedPost.is_deleted.is_(False),
            FeedPost.created_at >= prior.start_dt,
            FeedPost.created_at <= prior.end_dt,
        )
        .scalar()
        or 0
    )
    drops_delta = None
    if prior_count > 0:
        drops_delta = round(((len(posts) - prior_count) / prior_count) * 100.0, 1)

    most_reacted = None
    best_rx = -1
    for p in posts:
        counts = p.reaction_counts if isinstance(p.reaction_counts, dict) else {}
        total = sum(int(v or 0) for v in counts.values())
        if total > best_rx:
            best_rx = total
            text = (p.sanitized_text or p.raw_text or "").strip()
            most_reacted = (text[:80] + "…") if len(text) > 80 else text or None

    cred = (
        db.query(func.coalesce(func.sum(CredLedgerEntry.delta), 0))
        .filter(
            CredLedgerEntry.dealership_id == org_id,
            CredLedgerEntry.created_at >= window.start_dt,
            CredLedgerEntry.created_at <= window.end_dt,
            CredLedgerEntry.delta > 0,
        )
        .scalar()
    )
    cred_val = int(cred or 0)

    follow_edges = (
        db.query(func.count())
        .select_from(EntityFollow)
        .join(Profile, Profile.id == EntityFollow.follower_id)
        .filter(Profile.organization_id == org_id)
        .scalar()
        or 0
    )

    return EngagementOut(
        drops_posted=len(posts),
        cred_awarded=cred_val,
        most_reacted_drop=most_reacted if best_rx > 0 else None,
        follow_edges=int(follow_edges),
        sample_size=len(posts),
        empty_message=None,
        window=window_key,
        drops_delta=drops_delta,
    )


def build_content_health(
    db: Session, org_id: UUID, window: DateRange, window_key: str
) -> ContentHealthOut:
    del window  # freshness is point-in-time; window kept for API consistency
    health = org_company_health(db, str(org_id))
    counts = {"verified": 0, "likely": 0, "disputed": 0, "unknown": 0}
    flagged: list[ContentHealthFlaggedOut] = []
    for field in health.fields.values():
        freshness = (
            field.freshness.value if hasattr(field.freshness, "value") else str(field.freshness)
        )
        state = _FRESHNESS_TO_STATE.get(freshness, "unknown")
        counts[state] = counts.get(state, 0) + 1
        if state in {"likely", "disputed", "unknown"}:
            flagged.append(
                ContentHealthFlaggedOut(
                    field_key=field.field_key,
                    field_label=field.field_label,
                    state=state,
                )
            )

    sample = sum(counts.values())
    all_current = sample > 0 and counts["verified"] == sample and health.unresolved_conflicts == 0
    empty_message = "All content is current" if all_current else None
    if sample == 0:
        empty_message = "Company Information has not been set up yet."

    return ContentHealthOut(
        states=[
            ContentHealthStateOut(key=k, label=_STATE_LABELS[k], count=counts[k])  # type: ignore[arg-type]
            for k in ("verified", "likely", "disputed", "unknown")
        ],
        unresolved_conflicts=int(health.unresolved_conflicts or 0),
        flagged=flagged[:20],
        all_current=all_current,
        sample_size=sample,
        empty_message=empty_message,
        window=window_key,
    )


def build_assignments(
    db: Session, org_id: UUID, window: DateRange, window_key: str
) -> AssignmentsOut:
    del window
    assignments = (
        db.query(PracticeDeskAssignment)
        .filter(PracticeDeskAssignment.org_id == org_id)
        .order_by(PracticeDeskAssignment.created_at.desc())
        .limit(40)
        .all()
    )
    if not assignments:
        return AssignmentsOut(
            assignments=[],
            sample_size=0,
            empty_message="No active assignments right now.",
            window=window_key,
        )

    out: list[AssignmentRowOut] = []
    for a in assignments:
        completions = (
            db.query(PracticeDeskAssignmentCompletion, Profile)
            .join(Profile, Profile.id == PracticeDeskAssignmentCompletion.rep_id)
            .filter(PracticeDeskAssignmentCompletion.assignment_id == a.id)
            .all()
        )
        if not completions:
            # Expand group members as not_started
            members = (
                db.query(Profile)
                .join(RepGroupMember, RepGroupMember.profile_id == Profile.id)
                .filter(RepGroupMember.group_id == a.assigned_to_group_id)
                .all()
            )
            rep_rows = [
                AssignmentRepOut(user_id=str(m.id), name=_display_name(m), status="not_started")
                for m in members
            ]
        else:
            rep_rows = [
                AssignmentRepOut(
                    user_id=str(p.id),
                    name=_display_name(p),
                    status=(c.status or "not_started"),
                )
                for c, p in completions
            ]

        completed_count = sum(1 for r in rep_rows if r.status == "completed")
        session = (
            db.query(PracticeDeskSession).filter(PracticeDeskSession.id == a.session_id).first()
        )
        title = (
            (
                getattr(session, "title", None)
                or getattr(session, "listing_address", None)
                or "Practice assignment"
            )
            if session
            else "Practice assignment"
        )
        # Only keep assignments that still have incomplete reps, or were created recently.
        if completed_count >= len(rep_rows) and rep_rows:
            continue
        out.append(
            AssignmentRowOut(
                assignment_id=str(a.id),
                title=str(title)[:120],
                due_at=_aware(a.due_at),
                completions=rep_rows,
                completed_count=completed_count,
                total_count=len(rep_rows),
            )
        )

    if not out:
        return AssignmentsOut(
            assignments=[],
            sample_size=0,
            empty_message="No active assignments right now.",
            window=window_key,
        )

    return AssignmentsOut(
        assignments=out,
        sample_size=len(out),
        empty_message=None,
        window=window_key,
    )


def build_location_comparison(
    db: Session,
    auth: Any,
    *,
    window: DateRange,
    window_key: str,
) -> LocationComparisonOut:
    del window
    if not getattr(auth, "is_owner", False):
        return LocationComparisonOut(
            locations=[],
            sample_size=0,
            hidden=True,
            empty_message=None,
            window=window_key,
        )

    try:
        from app.features.owner_portfolio.aggregates import build_store_rows
        from app.features.owner_portfolio.service import ensure_group
        from app.features.owner_portfolio.tenancy import list_child_dealerships
    except Exception:
        return LocationComparisonOut(
            locations=[],
            sample_size=0,
            hidden=True,
            empty_message=None,
            window=window_key,
        )

    group = ensure_group(db, auth)
    units = list_child_dealerships(db, group.id)
    if len(units) <= 1:
        return LocationComparisonOut(
            locations=[],
            sample_size=0,
            hidden=True,
            empty_message=None,
            window=window_key,
        )

    stores = build_store_rows(db, units)
    scored: list[tuple[float, LocationRowOut]] = []
    for store in stores:
        # Composite momentum from real store metrics (higher = healthier).
        completion = float(store.module_completion_pct or 0.0)
        drop_penalty = min(40.0, float(store.high_risk_dropoffs or 0) * 5.0)
        sale_bonus = float(store.lead_to_sale_pct or 0.0) * 0.3
        momentum = round(completion - drop_penalty + sale_bonus, 1)
        scored.append(
            (
                momentum,
                LocationRowOut(
                    dealership_id=str(store.dealership_id),
                    name=store.dealership_name,
                    momentum_score=momentum,
                    risk_rank=0,
                    sample_size=1,
                ),
            )
        )

    scored.sort(key=lambda pair: pair[0])  # worst-first
    locations = []
    for i, (_, row) in enumerate(scored):
        row.risk_rank = i + 1
        locations.append(row)

    return LocationComparisonOut(
        locations=locations,
        sample_size=len(locations),
        hidden=False,
        empty_message=None,
        window=window_key,
    )


def metric_period_values(
    db: Session, org_id: UUID, metric_key: str, window: DateRange
) -> tuple[Optional[float], int]:
    """Return (current aggregate, sample_size) for insight diffs."""
    if metric_key == "close_rate":
        series = hero_compute.compute_close_rate(db, org_id, org_id, window)
    elif metric_key == "ramp_speed":
        series = hero_compute.compute_ramp_speed(db, org_id, org_id, window)
    elif metric_key == "hatch_completion_rate":
        enrollments = (
            db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.organization_id == org_id,
                HatchEnrollment.enrolled_at <= window.end_dt,
            )
            .all()
        )
        if not enrollments:
            return None, 0
        done = sum(
            1
            for e in enrollments
            if e.graduated_at or (e.status or "").lower() in {"completed", "graduated"}
        )
        return round(done / len(enrollments) * 100.0, 1), len(enrollments)
    elif metric_key == "practice_activity":
        series = hero_compute.compute_practice_activity_index(db, org_id, org_id, window)
    else:
        return None, 0

    vals = [p.value for p in series.points if p.sample_size > 0]
    sample = sum(p.sample_size for p in series.points)
    if not vals:
        return None, 0
    return round(sum(vals) / len(vals), 2), sample
