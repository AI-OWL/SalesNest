"""
Hatch Admin Monitoring Service - Business logic for monitoring rep progress
"""

import logging
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.features.auth.role_model import LEGACY_REP_ROLES
from app.features.settings.profile_email import resolve_profile_email
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.profiles import Profile
from app.models.rep_flags import RepFlag
from app.models.session_scores import SessionScore
from app.models.team_invitations import TeamInvitation
from app.models.training_sessions import TrainingSession

from .analytics_range import AnalyticsWindow, resolve_analytics_window
from .monitoring_schemas import (
    AdminCohortsResponse,
    AdminCohortTeam,
    AllRepsProgressResponse,
    AnalyticsOverviewResponse,
    AnalyticsSearchableMember,
    AnalyticsSearchableMembersResponse,
    CompletionPoint,
    HeatmapCell,
    LoginActivityCell,
    MemberAnalyticsSliceResponse,
    ModuleActivityRow,
    ModuleAnalyticsResponse,
    ModuleCoachingBullet,
    ModuleProgressSummary,
    ModuleScoreTrendPoint,
    ProgressStatusPoint,
    RepCourseRecRow,
    RepDetailedProgress,
    RepFlagsListResponse,
    RepProgressSummary,
    RepSkillAnalyticsResponse,
    RepSkillSessionRow,
    ScoreBucket,
    StudyTimeDayPoint,
    TeamAnalyticsResponse,
    WorkspaceKpiSnapshot,
)

logger = logging.getLogger(__name__)

_DAY_LABELS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def _hour_slot(hour: int) -> int:
    if hour < 9:
        return 0
    if hour < 12:
        return 1
    if hour < 15:
        return 2
    if hour < 18:
        return 3
    if hour < 21:
        return 4
    return 5


def _session_duration_seconds(row: TrainingSession) -> int:
    if row.duration_seconds and row.duration_seconds > 0:
        return int(row.duration_seconds)
    started = _normalize_utc(row.started_at) or _normalize_utc(row.created_at)
    ended = _normalize_utc(row.completed_at)
    if started and ended and ended >= started:
        return max(0, int((ended - started).total_seconds()))
    return 0


def _compute_study_time_by_day(
    db,
    user_ids: set[UUID],
    window: AnalyticsWindow,
) -> list[StudyTimeDayPoint]:
    """Real practice minutes by weekday from training_sessions in the window."""
    buckets = {label: 0 for label in _DAY_LABELS}
    if not user_ids:
        return [StudyTimeDayPoint(day=d, minutes=0) for d in _DAY_LABELS]

    rows = (
        db.query(TrainingSession)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .all()
    )
    for row in rows:
        ts = _normalize_utc(row.started_at) or _normalize_utc(row.created_at)
        if ts is None:
            continue
        label = _DAY_LABELS[ts.weekday()]
        buckets[label] = buckets.get(label, 0) + max(0, _session_duration_seconds(row) // 60)

    return [StudyTimeDayPoint(day=d, minutes=buckets[d]) for d in _DAY_LABELS]


def _compute_login_activity(
    db,
    user_ids: set[UUID],
    *,
    lookback_days: int = 7,
) -> list[LoginActivityCell]:
    """Real activity density from training sessions + module progress updates (last N days)."""
    grid = [[0 for _ in range(6)] for _ in range(7)]
    if not user_ids:
        return []

    now = datetime.now(timezone.utc)
    start = now - timedelta(days=max(1, lookback_days))

    sessions = (
        db.query(TrainingSession.started_at, TrainingSession.created_at)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.created_at >= start,
            TrainingSession.created_at <= now,
        )
        .all()
    )
    for started_at, created_at in sessions:
        ts = _normalize_utc(started_at) or _normalize_utc(created_at)
        if ts is None:
            continue
        grid[ts.weekday()][_hour_slot(ts.hour)] += 1

    progress_ts = (
        db.query(HatchModuleProgress.updated_at, HatchModuleProgress.started_at)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(
            HatchEnrollment.user_id.in_(user_ids),
            HatchModuleProgress.updated_at >= start,
            HatchModuleProgress.updated_at <= now,
        )
        .all()
    )
    for updated_at, started_at in progress_ts:
        ts = _normalize_utc(updated_at) or _normalize_utc(started_at)
        if ts is None:
            continue
        grid[ts.weekday()][_hour_slot(ts.hour)] += 1

    out: list[LoginActivityCell] = []
    for dow in range(7):
        for slot in range(6):
            count = grid[dow][slot]
            if count > 0:
                out.append(LoginActivityCell(dow=dow, hour_slot=slot, count=count))
    return out


def _compute_progress_status_over_time(
    bundle: "_OrgMonitoringBundle",
    allowed_user_ids: Optional[set[UUID]],
    window: AnalyticsWindow,
) -> list[ProgressStatusPoint]:
    """
    Daily as-of module counts from real started_at / completed_at stamps.
    pending = assigned modules not yet started by that day.
    """
    module_events: list[tuple[Optional[datetime], Optional[datetime]]] = []
    for enrollment, _ in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        modules = bundle.modules_by_course.get(enrollment.course_id, [])
        prog_rows = bundle.progress_by_enrollment.get(enrollment.id, [])
        pmap = {str(p.module_id): p for p in prog_rows}
        for module in modules:
            progress = pmap.get(str(module.id))
            started = _normalize_utc(progress.started_at) if progress else None
            completed = _normalize_utc(progress.completed_at) if progress else None
            module_events.append((started, completed))

    total = len(module_events)
    points: list[ProgressStatusPoint] = []
    for i in range(window.days):
        d = window.start + timedelta(days=i)
        done = 0
        active = 0
        for started, completed in module_events:
            completed_by = completed is not None and completed.date() <= d
            started_by = started is not None and started.date() <= d
            if completed_by:
                done += 1
            elif started_by:
                active += 1
        pending = max(0, total - done - active)
        points.append(
            ProgressStatusPoint(
                date=d.isoformat(),
                done=done,
                active=active,
                pending=pending,
            )
        )
    return points


def _end_of_module_voice_enabled(module_metadata: object) -> bool:
    if not isinstance(module_metadata, dict):
        return False
    eomp = module_metadata.get("end_of_module_practice") or {}
    return isinstance(eomp, dict) and bool(eomp.get("enabled"))


def _voice_practice_fields(
    module_metadata: object, module_practice: object
) -> tuple[bool, Optional[bool], int, Optional[float]]:
    """Returns (enabled, passed_or_none, attempts, last_score_or_none)."""
    enabled = _end_of_module_voice_enabled(module_metadata)
    mp = module_practice if isinstance(module_practice, dict) else {}
    if not enabled:
        return False, None, 0, None
    attempts = int(mp.get("attempts") or 0)
    raw_last = mp.get("last_score")
    last_score = float(raw_last) if raw_last is not None else None
    if "passed" in mp and mp.get("passed") is not None:
        passed_opt: Optional[bool] = bool(mp.get("passed"))
    else:
        passed_opt = None
    return True, passed_opt, attempts, last_score


def _append_rep_summary(
    *,
    enrollment: HatchEnrollment,
    profile: Profile,
    modules: list,
    all_progress: list,
    resolved_email: Optional[str] = None,
) -> RepProgressSummary:
    progress_map = {str(p.module_id): p for p in all_progress}
    completed_count = sum(1 for p in all_progress if p.status == "completed")
    total_modules = len(modules)
    progress_pct = (completed_count / total_modules * 100) if total_modules > 0 else 0

    score_vals = []
    last_active = None
    for p in all_progress:
        for v in (p.milestone_call_score, p.assessment_quiz_score):
            if v is not None:
                score_vals.append(float(v))
        for ts in (p.completed_at, p.updated_at, p.started_at):
            if ts is not None and (last_active is None or ts > last_active):
                last_active = ts

    avg_score = round(sum(score_vals) / len(score_vals), 1) if score_vals else 0.0

    voice_practice_pending = 0
    for m in modules:
        meta = getattr(m, "module_metadata", None)
        if not _end_of_module_voice_enabled(meta):
            continue
        pr = progress_map.get(str(m.id))
        mp = getattr(pr, "module_practice", None) if pr else None
        mp_dict = mp if isinstance(mp, dict) else {}
        if not mp_dict.get("passed"):
            voice_practice_pending += 1

    return RepProgressSummary(
        user_id=enrollment.user_id,
        course_id=enrollment.course_id,
        full_name=profile.full_name if profile else None,
        email=resolved_email or (profile.email if profile else None),
        enrollment_status=enrollment.status,
        enrolled_at=enrollment.enrolled_at,
        graduated_at=enrollment.graduated_at,
        completed_modules=completed_count,
        total_modules=total_modules,
        progress_percent=round(progress_pct, 1),
        avg_score=avg_score,
        last_active_at=last_active,
        voice_practice_pending=voice_practice_pending,
    )


@dataclass
class _OrgMonitoringBundle:
    enrollments: list[HatchEnrollment]
    profiles_by_user: dict[UUID, Profile]
    modules_by_course: dict[UUID, list[HatchModule]]
    progress_by_enrollment: dict[UUID, list[HatchModuleProgress]]
    resolved_email_by_user: dict[UUID, str]


def _bundle_profile_email(
    bundle: _OrgMonitoringBundle, profile: Optional[Profile]
) -> Optional[str]:
    if not profile:
        return None
    resolved = bundle.resolved_email_by_user.get(profile.id, "").strip()
    if resolved:
        return resolved
    legacy = (profile.email or "").strip()
    return legacy or None


def _load_org_monitoring_bundle(db, organization_id: UUID) -> _OrgMonitoringBundle:
    """Bulk-load org monitoring data in a fixed number of queries (no N+1)."""
    enrollments = (
        db.query(HatchEnrollment).filter(HatchEnrollment.organization_id == organization_id).all()
    )
    if not enrollments:
        return _OrgMonitoringBundle([], {}, {}, {}, {})

    user_ids = list({e.user_id for e in enrollments})
    profiles = db.query(Profile).filter(Profile.id.in_(user_ids)).all()
    profiles_by_user = {p.id: p for p in profiles}
    resolved_email_by_user = {
        profile.id: resolve_profile_email(db, profile) for profile in profiles
    }

    course_ids = list({e.course_id for e in enrollments if e.course_id})
    modules_by_course: dict[UUID, list[HatchModule]] = defaultdict(list)
    if course_ids:
        modules = (
            db.query(HatchModule)
            .options(joinedload(HatchModule.content_blocks))
            .filter(HatchModule.course_id.in_(course_ids))
            .order_by(HatchModule.order_index)
            .all()
        )
        for module in modules:
            modules_by_course[module.course_id].append(module)

    enrollment_ids = [e.id for e in enrollments]
    progress_by_enrollment: dict[UUID, list[HatchModuleProgress]] = defaultdict(list)
    if enrollment_ids:
        progress_rows = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(enrollment_ids))
            .all()
        )
        for row in progress_rows:
            progress_by_enrollment[row.enrollment_id].append(row)

    return _OrgMonitoringBundle(
        enrollments=enrollments,
        profiles_by_user=profiles_by_user,
        modules_by_course=dict(modules_by_course),
        progress_by_enrollment=dict(progress_by_enrollment),
        resolved_email_by_user=resolved_email_by_user,
    )


def _scoped_rep_user_ids(
    db, organization_id: UUID, viewer_id: UUID, viewer_role: str
) -> Optional[set[UUID]]:
    """
    None = owner may see all sales-rep enrollments in the org.
    Set = admin/manager may only see reps they invited (accepted email invites).
    """
    role_l = (viewer_role or "").lower()
    if role_l in ("admin", "superadmin", "owner"):
        return None

    rows = (
        db.query(TeamInvitation.accepted_by_id)
        .filter(
            TeamInvitation.organization_id == organization_id,
            TeamInvitation.invited_by_id == viewer_id,
            TeamInvitation.status == "accepted",
            TeamInvitation.accepted_by_id.isnot(None),
        )
        .all()
    )
    return {row[0] for row in rows if row[0]}


def _viewer_may_access_rep(
    db, organization_id: UUID, viewer_id: UUID, viewer_role: str, target_user_id: UUID
) -> bool:
    allowed = _scoped_rep_user_ids(db, organization_id, viewer_id, viewer_role)
    if allowed is None:
        return True
    return target_user_id in allowed


MONITORED_LEARNER_ROLES = LEGACY_REP_ROLES | frozenset({"", "manager"})


def _is_monitored_learner(profile: Profile) -> bool:
    """Profiles whose Hatch enrollments appear in admin monitoring."""
    role_l = (profile.role or "").lower().strip()
    return role_l in MONITORED_LEARNER_ROLES


def _iter_salesrep_enrollments(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]] = None,
):
    for enrollment in bundle.enrollments:
        if allowed_user_ids is not None and enrollment.user_id not in allowed_user_ids:
            continue
        profile = bundle.profiles_by_user.get(enrollment.user_id)
        if not profile:
            continue
        if not _is_monitored_learner(profile):
            continue
        yield enrollment, profile


def _normalize_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _prior_analytics_window(window: AnalyticsWindow) -> AnalyticsWindow:
    prior_end = window.start - timedelta(days=1)
    prior_start = prior_end - timedelta(days=window.days - 1)
    return AnalyticsWindow(start=prior_start, end=prior_end, days=window.days)


def _date_in_window(d: date, window: AnalyticsWindow) -> bool:
    return window.start <= d <= window.end


def _dt_in_window(dt: Optional[datetime], window: AnalyticsWindow) -> bool:
    normalized = _normalize_utc(dt)
    if normalized is None:
        return False
    return window.start_dt <= normalized <= window.end_dt


def _count_enrolled_in_window(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
    window: AnalyticsWindow,
) -> int:
    count = 0
    for enrollment, _ in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        enrolled_at = _normalize_utc(enrollment.enrolled_at)
        if enrolled_at and _date_in_window(enrolled_at.date(), window):
            count += 1
    return count


def _count_graduated_in_window(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
    window: AnalyticsWindow,
) -> int:
    count = 0
    for enrollment, _ in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        graduated_at = _normalize_utc(enrollment.graduated_at)
        if graduated_at and _date_in_window(graduated_at.date(), window):
            count += 1
    return count


def _count_total_enrolled(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
) -> int:
    """Total sales-rep enrollments in scope, matching Team/Analytics totals."""
    return sum(1 for _enrollment, _profile in _iter_salesrep_enrollments(bundle, allowed_user_ids))


def _count_total_graduated(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
) -> int:
    """Total graduated enrollments in scope, matching Team/Analytics totals."""
    return sum(
        1
        for enrollment, _profile in _iter_salesrep_enrollments(bundle, allowed_user_ids)
        if enrollment.status == "graduated"
    )


def _avg_completion_as_of(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
    as_of: date,
) -> float:
    progress_values: list[float] = []
    for enrollment, _ in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        enrolled_at = _normalize_utc(enrollment.enrolled_at)
        if enrolled_at and enrolled_at.date() > as_of:
            continue
        modules = bundle.modules_by_course.get(enrollment.course_id, [])
        if not modules:
            continue
        progress_rows = bundle.progress_by_enrollment.get(enrollment.id, [])
        progress_map = {str(p.module_id): p for p in progress_rows}
        completed = 0
        for module in modules:
            progress = progress_map.get(str(module.id))
            if not progress or progress.status != "completed":
                continue
            completed_at = _normalize_utc(progress.completed_at)
            if completed_at is None or completed_at.date() <= as_of:
                completed += 1
        progress_values.append((completed / len(modules)) * 100)
    if not progress_values:
        return 0.0
    return round(sum(progress_values) / len(progress_values), 1)


def _count_practice_sessions_in_window(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
    window: AnalyticsWindow,
) -> int:
    count = 0
    for enrollment, _ in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        for progress in bundle.progress_by_enrollment.get(enrollment.id, []):
            for ts in (progress.completed_at, progress.started_at, progress.updated_at):
                if _dt_in_window(ts, window):
                    count += 1
                    break
    return count


def _scoped_salesrep_user_ids(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]],
) -> set[UUID]:
    return {
        enrollment.user_id for enrollment, _ in _iter_salesrep_enrollments(bundle, allowed_user_ids)
    }


def _count_voice_sessions_in_window(
    db,
    user_ids: set[UUID],
    window: AnalyticsWindow,
) -> int:
    if not user_ids:
        return 0
    return int(
        db.query(func.count(TrainingSession.id))
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .scalar()
        or 0
    )


def _kpi_delta(current: float, prior: float) -> Optional[float]:
    if current == 0 and prior == 0:
        return None
    if isinstance(current, int) and isinstance(prior, int):
        return float(current - prior)
    return round(float(current - prior), 1)


def _compute_workspace_kpis(
    db,
    bundle: _OrgMonitoringBundle,
    window: AnalyticsWindow,
    allowed_user_ids: Optional[set[UUID]],
) -> WorkspaceKpiSnapshot:
    prior = _prior_analytics_window(window)
    user_ids = _scoped_salesrep_user_ids(bundle, allowed_user_ids)

    # Headline people-count KPIs should match the Team page. Sessions remain
    # range-scoped below because the date toggles are intended to inspect activity.
    enrolled = _count_total_enrolled(bundle, allowed_user_ids)
    graduated = _count_total_graduated(bundle, allowed_user_ids)

    avg_completion = _avg_completion_as_of(bundle, allowed_user_ids, window.end)
    avg_completion_prior = _avg_completion_as_of(bundle, allowed_user_ids, prior.end)

    sessions = _count_practice_sessions_in_window(bundle, allowed_user_ids, window)
    sessions += _count_voice_sessions_in_window(db, user_ids, window)
    sessions_prior = _count_practice_sessions_in_window(bundle, allowed_user_ids, prior)
    sessions_prior += _count_voice_sessions_in_window(db, user_ids, prior)

    return WorkspaceKpiSnapshot(
        enrolled=enrolled,
        enrolled_delta=None,
        avg_completion=avg_completion,
        avg_completion_delta=_kpi_delta(avg_completion, avg_completion_prior),
        sessions=sessions,
        sessions_delta=_kpi_delta(sessions, sessions_prior),
        graduated=graduated,
        graduated_delta=None,
    )


def _build_all_reps_from_bundle(
    bundle: _OrgMonitoringBundle,
    allowed_user_ids: Optional[set[UUID]] = None,
) -> AllRepsProgressResponse:
    reps: list[RepProgressSummary] = []
    total_completed = 0
    total_graduated = 0

    for enrollment, profile in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        modules = bundle.modules_by_course.get(enrollment.course_id, [])
        all_progress = bundle.progress_by_enrollment.get(enrollment.id, [])

        if enrollment.status == "completed":
            total_completed += 1
        if enrollment.status == "graduated":
            total_graduated += 1

        reps.append(
            _append_rep_summary(
                enrollment=enrollment,
                profile=profile,
                modules=modules,
                all_progress=all_progress,
                resolved_email=_bundle_profile_email(bundle, profile),
            )
        )

    return AllRepsProgressResponse(
        reps=reps,
        total_enrolled=len(reps),
        total_completed=total_completed,
        total_graduated=total_graduated,
    )


def _build_team_analytics_from_bundle(
    bundle: _OrgMonitoringBundle,
    reps: list[RepProgressSummary],
    window: AnalyticsWindow,
    allowed_user_ids: Optional[set[UUID]] = None,
) -> TeamAnalyticsResponse:
    start = window.start
    end = window.end
    days = window.days

    buckets = [
        ScoreBucket(label="0-20", count=0),
        ScoreBucket(label="20-40", count=0),
        ScoreBucket(label="40-60", count=0),
        ScoreBucket(label="60-80", count=0),
        ScoreBucket(label="80-100", count=0),
    ]
    for r in reps:
        s = r.avg_score or 0
        idx = min(4, int(s // 20))
        if s >= 100:
            idx = 4
        buckets[idx].count += 1

    heatmap: list[HeatmapCell] = []
    modules_published = 0
    total_assigned_modules = 0
    completed_dates: list[date] = []

    salesrep_count = 0
    for enrollment, profile in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        if salesrep_count >= 40:
            break
        salesrep_count += 1

        modules = bundle.modules_by_course.get(enrollment.course_id, [])
        modules_published = max(modules_published, len(modules))
        total_assigned_modules += len(modules)
        prog_rows = bundle.progress_by_enrollment.get(enrollment.id, [])
        pmap = {str(p.module_id): p for p in prog_rows}
        rep_name = profile.full_name or _bundle_profile_email(bundle, profile) or "Rep"

        for m in modules:
            p = pmap.get(str(m.id))
            status = "not_started"
            score = None
            if p:
                if p.status == "completed":
                    status = "passed"
                    if p.completed_at is not None:
                        completed_dates.append(p.completed_at.date())
                    if p.assessment_quiz_score is not None:
                        score = float(p.assessment_quiz_score)
                    elif p.milestone_call_score is not None:
                        score = float(p.milestone_call_score)
                    else:
                        score = 80.0
                elif p.status == "in_progress":
                    status = "in_progress"
                    score = float(p.assessment_quiz_score or p.milestone_call_score or 40)
            meta = getattr(m, "module_metadata", None)
            mp = getattr(p, "module_practice", None) if p else None
            ven, vpass, vatt, vscore = _voice_practice_fields(meta, mp)
            md = meta if isinstance(meta, dict) else {}
            ws_health = md.get("workspace_health_status")
            health_override = ws_health if ws_health in ("on_track", "at_risk", "behind") else None
            heatmap.append(
                HeatmapCell(
                    module_id=str(m.id),
                    module_title=m.title,
                    user_id=str(enrollment.user_id),
                    rep_name=rep_name,
                    score=score,
                    status=status,
                    format=_derive_module_format(m),
                    workspace_health_status=health_override,
                    end_of_module_voice_enabled=ven,
                    voice_practice_passed=vpass,
                    voice_practice_attempts=vatt,
                    voice_practice_last_score=vscore,
                )
            )

    completed_dates.sort()
    completed_running = 0
    idx = 0
    completion_over_time: list[CompletionPoint] = []
    for i in range(days):
        d = start + timedelta(days=i)
        while idx < len(completed_dates) and completed_dates[idx] <= d:
            completed_running += 1
            idx += 1
        pct = (
            round((completed_running / total_assigned_modules) * 100, 1)
            if total_assigned_modules > 0
            else 0.0
        )
        completion_over_time.append(CompletionPoint(date=d.isoformat(), completion_pct=pct))

    return TeamAnalyticsResponse(
        completion_over_time=completion_over_time,
        score_distribution=buckets,
        heatmap=heatmap,
        modules_published=modules_published,
    )


def _derive_module_format(m: HatchModule) -> str:
    if m.has_milestone_call or getattr(m, "archetype", None) == "arena":
        return "live_sim"
    meta = getattr(m, "module_metadata", None) or {}
    flow = m.block_flow if isinstance(m.block_flow, list) else []
    flow_l = [str(x).lower() for x in flow]
    # Voice certification (module_assessment) — includes Company DNA overview modules
    # that intentionally disable end_of_module_practice but still end with a mic call.
    if "module_assessment" in flow_l or meta.get("company_dna_module") is True:
        return "live_sim"
    if _end_of_module_voice_enabled(meta):
        return "live_sim"
    try:
        from app.features.company_dna.company_overview_module import is_company_overview_module

        if is_company_overview_module(getattr(m, "title", None) or ""):
            return "live_sim"
    except Exception:
        pass
    if m.has_assessment_quiz:
        return "quiz"
    if m.is_required and any(x in ("milestone", "complete") for x in flow_l):
        return "milestone"
    return "async"


def _health_from_pass_rate(pass_rate: float) -> str:
    if pass_rate >= 72:
        return "on_track"
    if pass_rate >= 46:
        return "at_risk"
    return "behind"


def _resolve_health_status(meta: object, pass_rate: float) -> tuple[str, str]:
    md = meta if isinstance(meta, dict) else {}
    override = md.get("workspace_health_status")
    if override in ("on_track", "at_risk", "behind"):
        return str(override), "manual"
    return _health_from_pass_rate(pass_rate), "derived"


def _format_target_date(course: Optional[HatchCourse]) -> str:
    if course and course.published_at:
        return f"Published · {course.published_at.strftime('%b %d, %Y')}"
    return "Rolling"


def _module_code(module_id: UUID) -> str:
    s = str(module_id)
    return s if len(s) <= 14 else f"{s[:12]}…"


def _progress_score(p: HatchModuleProgress) -> Optional[float]:
    if p.assessment_quiz_score is not None:
        return float(p.assessment_quiz_score)
    if p.milestone_call_score is not None:
        return float(p.milestone_call_score)
    return None


def _build_module_score_trend(
    progress_rows: list[HatchModuleProgress], days: int
) -> list[ModuleScoreTrendPoint]:
    days = max(7, min(days, 90))
    today = date.today()
    num_buckets = 6
    bucket_len = max(1, days // num_buckets)
    bucket_scores: list[list[float]] = [[] for _ in range(num_buckets)]
    bucket_completions = [0] * num_buckets

    for p in progress_rows:
        if p.status != "completed" or p.completed_at is None:
            continue
        delta = (today - p.completed_at.date()).days
        if delta < 0 or delta >= days:
            continue
        idx = min(num_buckets - 1, delta // bucket_len)
        rev_idx = num_buckets - 1 - idx
        score = _progress_score(p)
        if score is not None:
            bucket_scores[rev_idx].append(score)
        bucket_completions[rev_idx] += 1

    out: list[ModuleScoreTrendPoint] = []
    for i in range(num_buckets):
        day_offset = min(days - 1, i * bucket_len + bucket_len // 2)
        d = today - timedelta(days=days - 1 - day_offset)
        scores = bucket_scores[i]
        avg = round(sum(scores) / len(scores), 1) if scores else 0.0
        out.append(
            ModuleScoreTrendPoint(
                date=d.isoformat(),
                avg_score=avg,
                completions=bucket_completions[i],
            )
        )
    return out


def _activity_category_for_call(call_type: str) -> str:
    return "simulation"


def _friendly_rep_name(profile: Optional[Profile]) -> str:
    if not profile:
        return "A team member"
    if profile.full_name and profile.full_name.strip():
        return profile.full_name.strip().split()[0]
    if profile.email:
        return profile.email.split("@")[0]
    return "A team member"


def _friendly_module_title(module: HatchModule) -> str:
    return (module.title or "this module").strip()


def _progress_timestamp(
    p: HatchModuleProgress,
    enrollment: Optional[HatchEnrollment] = None,
) -> datetime:
    for ts in (p.completed_at, p.started_at, p.updated_at, p.created_at):
        if ts is not None:
            return ts
    if enrollment and enrollment.enrolled_at is not None:
        return enrollment.enrolled_at
    return datetime.now(timezone.utc)


def _build_module_activity(
    module: HatchModule,
    cohort: list[tuple[HatchEnrollment, Profile, Optional[HatchModuleProgress]]],
    quiz_attempts: list[HatchQuizAttempt],
    call_attempts: list[HatchCallAttempt],
    progress_by_id: dict[UUID, HatchModuleProgress],
    limit: int = 25,
) -> list[ModuleActivityRow]:
    events: list[tuple[datetime, str, str, str]] = []
    title = _friendly_module_title(module)
    blocks_total = len(module.content_blocks) if module.content_blocks else 0

    for enrollment, profile, p in cohort:
        rep = _friendly_rep_name(profile)
        if p is None:
            ts = enrollment.enrolled_at or datetime.now(timezone.utc)
            events.append(
                (
                    ts,
                    "operations",
                    f"{rep} is enrolled but hasn't started {title} yet",
                    f"pending-{enrollment.id}",
                )
            )
            continue

        ts = _progress_timestamp(p, enrollment)
        status = (p.status or "not_started").lower()

        if status == "completed":
            score = _progress_score(p)
            if score is not None:
                body = f"{rep} completed {title} with a score of {int(round(score))}%"
            else:
                body = f"{rep} completed {title}"
            cat = "simulation" if module.has_milestone_call else "operations"
            events.append((p.completed_at or ts, cat, body, f"complete-{p.id}"))
        elif status == "in_progress":
            blocks_done = len(p.content_blocks_completed) if p.content_blocks_completed else 0
            if blocks_total > 0 and blocks_done > 0:
                body = f"{rep} is working through {title} ({blocks_done} of {blocks_total} sections done)"
            else:
                body = f"{rep} is working through {title}"
            events.append((ts, "operations", body, f"progress-{p.id}"))
        else:
            events.append(
                (
                    ts,
                    "operations",
                    f"{rep} hasn't started {title} yet",
                    f"not-started-{p.id}",
                )
            )

        meta = getattr(module, "module_metadata", None)
        mp = p.module_practice if isinstance(p.module_practice, dict) else {}
        if _end_of_module_voice_enabled(meta) and int(mp.get("attempts") or 0) > 0:
            vts = p.updated_at or ts
            last = mp.get("last_score")
            if last is not None:
                body = f"{rep} practiced the voice drill — scored {int(round(float(last)))}%"
            else:
                body = f"{rep} attempted the voice drill"
            events.append((vts, "simulation", body, f"voice-{p.id}"))

    for qa in quiz_attempts:
        prog = progress_by_id.get(qa.module_progress_id)
        if not prog:
            continue
        profile = next((pr for _, pr, px in cohort if px and px.id == prog.id), None)
        rep = _friendly_rep_name(profile)
        if qa.score is not None:
            body = f"{rep} took the {'assessment' if qa.quiz_type == 'assessment' else 'quiz'} — {int(round(qa.score))}%"
        else:
            body = f"{rep} submitted a {'assessment' if qa.quiz_type == 'assessment' else 'quiz'}"
        events.append((qa.created_at, "operations", body, f"quiz-{qa.id}"))

    for ca in call_attempts:
        prog = progress_by_id.get(ca.module_progress_id)
        if not prog:
            continue
        profile = next((pr for _, pr, px in cohort if px and px.id == prog.id), None)
        rep = _friendly_rep_name(profile)
        kind = "milestone call" if ca.call_type == "milestone" else "practice call"
        if ca.score is not None:
            body = f"{rep} finished a {kind} — scored {int(round(ca.score))}%"
        else:
            body = f"{rep} finished a {kind}"
        events.append(
            (
                ca.created_at,
                _activity_category_for_call(ca.call_type),
                body,
                f"call-{ca.id}",
            )
        )

    events.sort(key=lambda x: x[0], reverse=True)
    deduped: list[tuple[datetime, str, str, str]] = []
    seen_ids: set[str] = set()
    for ev in events:
        if ev[3] in seen_ids:
            continue
        seen_ids.add(ev[3])
        deduped.append(ev)

    return [
        ModuleActivityRow(
            id=ev_id,
            category=cat,
            body=body,
            occurred_at=ts.isoformat(),
        )
        for ts, cat, body, ev_id in deduped[:limit]
    ]


def _build_coaching_focus(
    module: HatchModule,
    pass_rate: int,
    not_started: int,
    low_scorers: int,
    voice_pending: int,
) -> list[ModuleCoachingBullet]:
    bullets: list[ModuleCoachingBullet] = []
    if low_scorers > 0:
        bullets.append(
            ModuleCoachingBullet(
                text=(
                    f"Review {low_scorers} rep(s) scoring below 55 on this module "
                    "in your next 1:1 block."
                )
            )
        )
    if pass_rate < 55:
        bullets.append(
            ModuleCoachingBullet(text="Schedule a focused simulation if pass rate stays under 55%.")
        )
    if not_started > 0:
        bullets.append(
            ModuleCoachingBullet(
                text=(
                    f"{not_started} rep(s) have not started — nudge enrollment "
                    "before the next sprint review."
                )
            )
        )
    meta = getattr(module, "module_metadata", None)
    if voice_pending > 0 and _end_of_module_voice_enabled(meta):
        bullets.append(
            ModuleCoachingBullet(
                text=(f"{voice_pending} rep(s) still need to pass the end-of-module voice drill.")
            )
        )
    if not bullets:
        bullets.append(
            ModuleCoachingBullet(
                text="Module is on track — keep monitoring completion in Team progress."
            )
        )
    return bullets[:3]


def _build_module_analytics_from_bundle(
    bundle: _OrgMonitoringBundle,
    module: HatchModule,
    course: HatchCourse,
    days: int,
    allowed_user_ids: Optional[set[UUID]],
    quiz_attempts: list[HatchQuizAttempt],
    call_attempts: list[HatchCallAttempt],
) -> ModuleAnalyticsResponse:
    days = max(7, min(days, 90))
    module_id = module.id
    progress_rows: list[HatchModuleProgress] = []
    cohort: list[tuple[HatchEnrollment, Profile, Optional[HatchModuleProgress]]] = []

    passed = in_progress = not_started = 0
    score_vals: list[float] = []
    low_scorers = 0
    voice_pending = 0
    meta = getattr(module, "module_metadata", None) or {}

    for enrollment, profile in _iter_salesrep_enrollments(bundle, allowed_user_ids):
        if enrollment.course_id != module.course_id:
            continue
        pmap = {str(p.module_id): p for p in bundle.progress_by_enrollment.get(enrollment.id, [])}
        p = pmap.get(str(module_id))
        cohort.append((enrollment, profile, p))
        if p:
            progress_rows.append(p)
            if p.status == "completed":
                passed += 1
                sc = _progress_score(p)
                if sc is not None:
                    score_vals.append(sc)
                    if sc < 55:
                        low_scorers += 1
            elif p.status == "in_progress":
                in_progress += 1
                sc = _progress_score(p)
                if sc is not None and sc < 55:
                    low_scorers += 1
            else:
                not_started += 1
        else:
            not_started += 1

        if _end_of_module_voice_enabled(meta):
            mp = getattr(p, "module_practice", None) if p else None
            mp_dict = mp if isinstance(mp, dict) else {}
            if not mp_dict.get("passed"):
                voice_pending += 1

    rep_count = passed + in_progress + not_started
    pass_rate = round((passed / rep_count) * 100) if rep_count > 0 else 0
    completion_pct = round((passed / rep_count) * 100, 1) if rep_count > 0 else 0.0
    avg_score = round(sum(score_vals) / len(score_vals), 1) if score_vals else None
    health_status, health_source = _resolve_health_status(meta, pass_rate)

    progress_by_id = {p.id: p for p in progress_rows}
    activity = _build_module_activity(
        module,
        cohort,
        quiz_attempts,
        call_attempts,
        progress_by_id,
    )

    order_idx = int(module.order_index or 0)
    return ModuleAnalyticsResponse(
        module_id=str(module_id),
        module_title=module.title or "Module",
        module_code=_module_code(module_id),
        order_index=order_idx,
        format=_derive_module_format(module),
        course_title=course.title or "Program",
        target_date=_format_target_date(course),
        rep_count=rep_count,
        passed_count=passed,
        in_progress_count=in_progress,
        not_started_count=not_started,
        pass_rate=pass_rate,
        completion_pct=completion_pct,
        avg_score=avg_score,
        health_status=health_status,
        health_status_source=health_source,
        score_trend=_build_module_score_trend(progress_rows, days),
        activity=activity,
        coaching_focus=_build_coaching_focus(
            module, pass_rate, not_started, low_scorers, voice_pending
        ),
        range_days=days,
    )


def _module_progress_summary(
    m: HatchModule, p: Optional[HatchModuleProgress]
) -> ModuleProgressSummary:
    blocks_total = len(m.content_blocks) if m.content_blocks else 0
    blocks_completed = len(p.content_blocks_completed) if p else 0
    meta = getattr(m, "module_metadata", None)
    mp = getattr(p, "module_practice", None) if p else None
    ven, vpass, vatt, vscore = _voice_practice_fields(meta, mp)
    return ModuleProgressSummary(
        module_id=m.id,
        module_title=m.title,
        order_index=m.order_index,
        status=p.status if p else "not_started",
        blocks_completed=blocks_completed,
        blocks_total=blocks_total,
        milestone_call_passed=p.milestone_call_passed if p else None,
        assessment_quiz_passed=p.assessment_quiz_passed if p else None,
        time_spent_seconds=p.time_spent_seconds if p else 0,
        end_of_module_voice_enabled=ven,
        voice_practice_passed=vpass,
        voice_practice_attempts=vatt,
        voice_practice_last_score=vscore,
    )


class HatchMonitoringService:
    def get_all_reps_progress(
        self, organization_id: UUID, viewer_id: UUID, viewer_role: str
    ) -> AllRepsProgressResponse:
        with get_db_session() as db:
            allowed = _scoped_rep_user_ids(db, organization_id, viewer_id, viewer_role)
            bundle = _load_org_monitoring_bundle(db, organization_id)
            return _build_all_reps_from_bundle(bundle, allowed)

    def get_searchable_members(
        self, organization_id: UUID, viewer_id: UUID, viewer_role: str
    ) -> AnalyticsSearchableMembersResponse:
        """Fast member list for analytics search — scoped to viewer's invited reps."""
        with get_db_session() as db:
            allowed = _scoped_rep_user_ids(db, organization_id, viewer_id, viewer_role)
            bundle = _load_org_monitoring_bundle(db, organization_id)
            reps_resp = _build_all_reps_from_bundle(bundle, allowed)
            progress_by_user = {r.user_id: r for r in reps_resp.reps}

            q = db.query(Profile).filter(Profile.organization_id == organization_id)
            q = q.filter(func.lower(Profile.role).in_(tuple(MONITORED_LEARNER_ROLES)))
            if allowed is not None:
                if not allowed:
                    return AnalyticsSearchableMembersResponse(members=[])
                q = q.filter(Profile.id.in_(allowed))

            profiles = q.order_by(Profile.full_name.asc().nullslast(), Profile.email.asc()).all()
            members: list[AnalyticsSearchableMember] = []
            for profile in profiles:
                rep = progress_by_user.get(profile.id)
                members.append(
                    AnalyticsSearchableMember(
                        user_id=profile.id,
                        full_name=profile.full_name,
                        email=(
                            rep.email
                            if rep and rep.email
                            else _bundle_profile_email(bundle, profile)
                        ),
                        progress_percent=rep.progress_percent if rep else 0.0,
                    )
                )
            return AnalyticsSearchableMembersResponse(members=members)

    def get_analytics_overview(
        self,
        organization_id: UUID,
        viewer_id: UUID,
        viewer_role: str,
        days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> AnalyticsOverviewResponse:
        """One round trip for the admin analytics page."""
        window = resolve_analytics_window(days, start_date, end_date)
        with get_db_session() as db:
            allowed = _scoped_rep_user_ids(db, organization_id, viewer_id, viewer_role)
            bundle = _load_org_monitoring_bundle(db, organization_id)
            reps_resp = _build_all_reps_from_bundle(bundle, allowed)
            team = _build_team_analytics_from_bundle(bundle, reps_resp.reps, window, allowed)
            kpis = _compute_workspace_kpis(db, bundle, window, allowed)
            user_ids = _scoped_salesrep_user_ids(bundle, allowed)
            study_time = _compute_study_time_by_day(db, user_ids, window)
            login_activity = _compute_login_activity(db, user_ids, lookback_days=7)
            progress_status = _compute_progress_status_over_time(bundle, allowed, window)
            return AnalyticsOverviewResponse(
                reps=reps_resp.reps,
                total_enrolled=reps_resp.total_enrolled,
                total_completed=reps_resp.total_completed,
                total_graduated=reps_resp.total_graduated,
                completion_over_time=team.completion_over_time,
                score_distribution=team.score_distribution,
                heatmap=team.heatmap,
                modules_published=team.modules_published,
                workspace_kpis=kpis,
                study_time_by_day=study_time,
                login_activity=login_activity,
                progress_status_over_time=progress_status,
                range_days=window.days,
                start_date=window.start.isoformat(),
                end_date=window.end.isoformat(),
            )

    def get_member_analytics_slice(
        self,
        organization_id: UUID,
        user_id: str,
        viewer_id: UUID,
        viewer_role: str,
        days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> MemberAnalyticsSliceResponse:
        """Member drill-down in one request (detail + session trend)."""
        window = resolve_analytics_window(days, start_date, end_date)
        range_days = window.days
        try:
            target_uuid = UUID(str(user_id))
        except ValueError:
            return MemberAnalyticsSliceResponse(
                detail=None,
                sessions=[],
                range_days=range_days,
                start_date=window.start.isoformat(),
                end_date=window.end.isoformat(),
            )

        with get_db_session() as db:
            if not _viewer_may_access_rep(db, organization_id, viewer_id, viewer_role, target_uuid):
                return MemberAnalyticsSliceResponse(
                    detail=None,
                    sessions=[],
                    range_days=range_days,
                    start_date=window.start.isoformat(),
                    end_date=window.end.isoformat(),
                )

            enrollment = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.organization_id == organization_id,
                    HatchEnrollment.user_id == user_id,
                )
                .first()
            )
            if not enrollment:
                return MemberAnalyticsSliceResponse(
                    detail=None,
                    sessions=[],
                    range_days=range_days,
                    start_date=window.start.isoformat(),
                    end_date=window.end.isoformat(),
                )

            profile = db.query(Profile).filter(Profile.id == user_id).first()
            modules = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.course_id == enrollment.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            all_progress = (
                db.query(HatchModuleProgress)
                .filter(HatchModuleProgress.enrollment_id == enrollment.id)
                .all()
            )
            progress_map = {str(p.module_id): p for p in all_progress}

            module_summaries = []
            completed_count = 0
            total_time = 0
            for m in modules:
                p = progress_map.get(str(m.id))
                if p and p.status == "completed":
                    completed_count += 1
                if p:
                    total_time += p.time_spent_seconds or 0
                module_summaries.append(_module_progress_summary(m, p))

            total_modules = len(modules)
            progress_pct = (completed_count / total_modules * 100) if total_modules > 0 else 0
            member_email = resolve_profile_email(db, profile) if profile else None

            detail = RepDetailedProgress(
                user_id=enrollment.user_id,
                full_name=profile.full_name if profile else None,
                email=member_email or (profile.email if profile else None),
                enrollment_id=enrollment.id,
                enrollment_status=enrollment.status,
                enrolled_at=enrollment.enrolled_at,
                started_at=enrollment.started_at,
                completed_at=enrollment.completed_at,
                graduated_at=enrollment.graduated_at,
                modules=module_summaries,
                completed_modules=completed_count,
                total_modules=total_modules,
                progress_percent=round(progress_pct, 1),
                total_time_spent_seconds=total_time,
            )

            member_ids = {target_uuid}
            study_time = _compute_study_time_by_day(db, member_ids, window)
            login_activity = _compute_login_activity(db, member_ids, lookback_days=7)
            # Member progress stack: as-of counts from this enrollment's modules only.
            member_bundle_events = []
            for m in modules:
                p = progress_map.get(str(m.id))
                started = _normalize_utc(p.started_at) if p else None
                completed = _normalize_utc(p.completed_at) if p else None
                member_bundle_events.append((started, completed))
            progress_status: list[ProgressStatusPoint] = []
            for i in range(window.days):
                d = window.start + timedelta(days=i)
                done = 0
                active = 0
                for started, completed in member_bundle_events:
                    completed_by = completed is not None and completed.date() <= d
                    started_by = started is not None and started.date() <= d
                    if completed_by:
                        done += 1
                    elif started_by:
                        active += 1
                progress_status.append(
                    ProgressStatusPoint(
                        date=d.isoformat(),
                        done=done,
                        active=active,
                        pending=max(0, len(member_bundle_events) - done - active),
                    )
                )

        skill = self.get_rep_skill_analytics(
            organization_id,
            user_id,
            range_days=days,
            start_date=start_date,
            end_date=end_date,
        )
        return MemberAnalyticsSliceResponse(
            detail=detail,
            sessions=skill.sessions,
            study_time_by_day=study_time,
            login_activity=login_activity,
            progress_status_over_time=progress_status,
            range_days=range_days,
            start_date=window.start.isoformat(),
            end_date=window.end.isoformat(),
        )

    def get_rep_detailed_progress(
        self, organization_id: UUID, user_id: str, viewer_id: UUID, viewer_role: str
    ) -> Optional[RepDetailedProgress]:
        try:
            target_uuid = UUID(str(user_id))
        except ValueError:
            return None

        with get_db_session() as db:
            if not _viewer_may_access_rep(db, organization_id, viewer_id, viewer_role, target_uuid):
                return None

            enrollment = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.organization_id == organization_id,
                    HatchEnrollment.user_id == user_id,
                )
                .first()
            )
            if not enrollment:
                return None

            profile = db.query(Profile).filter(Profile.id == user_id).first()
            modules = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.course_id == enrollment.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            all_progress = (
                db.query(HatchModuleProgress)
                .filter(HatchModuleProgress.enrollment_id == enrollment.id)
                .all()
            )
            progress_map = {str(p.module_id): p for p in all_progress}

            module_summaries = []
            completed_count = 0
            total_time = 0

            for m in modules:
                p = progress_map.get(str(m.id))
                if p and p.status == "completed":
                    completed_count += 1
                if p:
                    total_time += p.time_spent_seconds or 0

                module_summaries.append(_module_progress_summary(m, p))

            total_modules = len(modules)
            progress_pct = (completed_count / total_modules * 100) if total_modules > 0 else 0
            member_email = resolve_profile_email(db, profile) if profile else None

            return RepDetailedProgress(
                user_id=enrollment.user_id,
                full_name=profile.full_name if profile else None,
                email=member_email or (profile.email if profile else None),
                enrollment_id=enrollment.id,
                enrollment_status=enrollment.status,
                enrolled_at=enrollment.enrolled_at,
                started_at=enrollment.started_at,
                completed_at=enrollment.completed_at,
                graduated_at=enrollment.graduated_at,
                modules=module_summaries,
                completed_modules=completed_count,
                total_modules=total_modules,
                progress_percent=round(progress_pct, 1),
                total_time_spent_seconds=total_time,
            )

    def get_team_analytics(
        self,
        organization_id: UUID,
        viewer_id: UUID,
        viewer_role: str,
        days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> TeamAnalyticsResponse:
        """Charts + heatmap data for owner team progress UI."""
        window = resolve_analytics_window(days, start_date, end_date)
        with get_db_session() as db:
            allowed = _scoped_rep_user_ids(db, organization_id, viewer_id, viewer_role)
            bundle = _load_org_monitoring_bundle(db, organization_id)
            reps_resp = _build_all_reps_from_bundle(bundle, allowed)
            team = _build_team_analytics_from_bundle(bundle, reps_resp.reps, window, allowed)
            kpis = _compute_workspace_kpis(db, bundle, window, allowed)
            return team.model_copy(
                update={
                    "workspace_kpis": kpis,
                    "range_days": window.days,
                    "start_date": window.start.isoformat(),
                    "end_date": window.end.isoformat(),
                }
            )

    def get_admin_cohorts(self, organization_id: UUID) -> AdminCohortsResponse:
        """Cohorts = Hatch courses with at least one enrollment (team selector)."""
        audience_colors = {
            "new_hire": "#4f8ef7",
            "experienced": "#8b7cf8",
            "existing": "#4a90b8",
            "manager": "#b8864a",
            "all_reps": "#22c55e",
            "mixed": "#a78bfa",
        }

        with get_db_session() as db:
            enrollments = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.organization_id == organization_id)
                .all()
            )
            rep_ids_by_course: Counter[str] = Counter()
            for en in enrollments:
                profile = db.query(Profile).filter(Profile.id == en.user_id).first()
                if not profile:
                    continue
                if not _is_monitored_learner(profile):
                    continue
                rep_ids_by_course[str(en.course_id)] += 1

            course_ids = list(rep_ids_by_course.keys())
            courses: list[HatchCourse] = []
            if course_ids:
                courses = (
                    db.query(HatchCourse)
                    .filter(
                        HatchCourse.organization_id == organization_id,
                        HatchCourse.id.in_([UUID(cid) for cid in course_ids]),
                    )
                    .all()
                )

            teams: list[AdminCohortTeam] = []
            total_reps = 0
            for course in courses:
                cid = str(course.id)
                count = rep_ids_by_course.get(cid, 0)
                if count <= 0:
                    continue
                total_reps += count
                aud = (course.library_audience or "").strip().lower()
                teams.append(
                    AdminCohortTeam(
                        id=cid,
                        name=(course.title or "Program").strip()[:120],
                        color=audience_colors.get(aud, "#4f8ef7"),
                        rep_count=count,
                    )
                )

            teams.sort(key=lambda t: (-t.rep_count, t.name.lower()))
            all_team = AdminCohortTeam(
                id="all",
                name="All teams",
                color="#4f8ef7",
                rep_count=total_reps,
            )
            return AdminCohortsResponse(teams=[all_team, *teams])

    def get_rep_skill_analytics(
        self,
        organization_id: UUID,
        user_id: str,
        range_days: int = 30,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> RepSkillAnalyticsResponse:
        window = resolve_analytics_window(range_days, start_date, end_date)
        current_start = window.start_dt
        current_end = window.end_dt
        prior_start = window.prior_start_dt

        def _num(v: object, fallback: float = 50.0) -> float:
            try:
                return float(v)  # type: ignore[arg-type]
            except (TypeError, ValueError):
                return fallback

        def _dims_from_scores(
            ton: float, pac: float, obj: float, tlr: float, ovr: float
        ) -> dict[str, int]:
            return {
                "Empathy": int(max(0, min(100, ton * 0.95))),
                "Confidence": int(max(0, min(100, ovr * 0.98))),
                "Objection Handling": int(max(0, min(100, obj))),
                "Clarity": int(max(0, min(100, ton * 0.85 + pac * 0.15))),
                "Pacing": int(max(0, min(100, pac))),
                "Active Listening": int(max(0, min(100, tlr))),
                "Closing": int(max(0, min(100, ovr * 0.92 + obj * 0.08))),
                "Rapport": int(max(0, min(100, ton * 0.90 + ovr * 0.10))),
            }

        def _avg_dims(rows: list) -> dict[str, float]:
            if not rows:
                return {}
            totals: dict[str, float] = {}
            for ton, pac, obj, tlr, ovr in rows:
                d = _dims_from_scores(_num(ton), _num(pac), _num(obj), _num(tlr), _num(ovr))
                for k, v in d.items():
                    totals[k] = totals.get(k, 0.0) + v
            return {k: totals[k] / len(rows) for k in totals}

        sessions_out: list[RepSkillSessionRow] = []
        deltas: dict[str, int] = {}
        trend = 0
        course_recs: list[RepCourseRecRow] = []

        with get_db_session() as db:
            enrollment = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.organization_id == organization_id,
                    HatchEnrollment.user_id == user_id,
                )
                .order_by(HatchEnrollment.enrolled_at.desc())
                .first()
            )

            if enrollment:
                modules = (
                    db.query(HatchModule)
                    .filter(HatchModule.course_id == enrollment.course_id)
                    .order_by(HatchModule.order_index)
                    .all()
                )
                progress_rows = (
                    db.query(HatchModuleProgress)
                    .filter(HatchModuleProgress.enrollment_id == enrollment.id)
                    .all()
                )
                pmap = {str(p.module_id): p for p in progress_rows}
                session_candidates: list[tuple[datetime, str, float]] = []
                for m in modules:
                    p = pmap.get(str(m.id))
                    if not p:
                        continue
                    score = None
                    if p.assessment_quiz_score is not None:
                        score = float(p.assessment_quiz_score)
                    elif p.milestone_call_score is not None:
                        score = float(p.milestone_call_score)
                    else:
                        meta = getattr(m, "module_metadata", None) or {}
                        eomp = meta.get("end_of_module_practice") if isinstance(meta, dict) else {}
                        if isinstance(eomp, dict) and eomp.get("enabled"):
                            mp = p.module_practice if isinstance(p.module_practice, dict) else {}
                            if mp.get("last_score") is not None:
                                score = float(mp["last_score"])
                    if score is None:
                        continue
                    ts = p.completed_at or p.updated_at or p.started_at or enrollment.enrolled_at
                    session_candidates.append((ts, m.title or "Practice module", score))

                session_candidates.sort(key=lambda x: x[0], reverse=True)
                for ts, title, score in session_candidates:
                    if ts is None:
                        continue
                    if ts.tzinfo is None:
                        ts = ts.replace(tzinfo=timezone.utc)
                    if ts < current_start or ts > current_end:
                        continue
                    sessions_out.append(
                        RepSkillSessionRow(
                            name=title[:200],
                            date=ts.strftime("%b %d, %Y") if ts else "—",
                            score=int(max(0, min(100, round(score)))),
                        )
                    )
                    if len(sessions_out) >= 5:
                        break

            score_rows = (
                db.query(
                    SessionScore.tonality_score,
                    SessionScore.pacing_score,
                    SessionScore.objection_handling_score,
                    SessionScore.talk_listen_ratio,
                    SessionScore.overall_score,
                    TrainingSession.created_at,
                )
                .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
                .filter(TrainingSession.user_id == user_id)
                .all()
            )

            current_rows = []
            prior_rows = []
            for row in score_rows:
                created = row[5]
                if created is None:
                    continue
                if created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
                tup = (row[0], row[1], row[2], row[3], row[4])
                if created >= current_start and created <= current_end:
                    current_rows.append(tup)
                elif prior_start <= created < current_start:
                    prior_rows.append(tup)

            if not sessions_out and score_rows:
                for row in sorted(
                    [r for r in score_rows if r[5] is not None],
                    key=lambda r: r[5],
                    reverse=True,
                )[:5]:
                    created = row[5]
                    if created and created.tzinfo is None:
                        created = created.replace(tzinfo=timezone.utc)
                    ovr = _num(row[4])
                    sessions_out.append(
                        RepSkillSessionRow(
                            name="Voice practice session",
                            date=created.strftime("%b %d, %Y") if created else "—",
                            score=int(max(0, min(100, round(ovr)))),
                        )
                    )

            cur_avg = _avg_dims(current_rows)
            pri_avg = _avg_dims(prior_rows)
            all_dims = set(cur_avg) | set(pri_avg)
            for dim in all_dims:
                c = cur_avg.get(dim)
                p = pri_avg.get(dim)
                if c is not None and p is not None:
                    deltas[dim] = int(round(c - p))
                elif c is not None:
                    deltas[dim] = 0

            if cur_avg and pri_avg:
                trend = int(
                    round(
                        sum(cur_avg.values()) / len(cur_avg) - sum(pri_avg.values()) / len(pri_avg)
                    )
                )
            elif cur_avg:
                trend = 0

            weak_dims: list[str] = []

            courses = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.organization_id == organization_id,
                    HatchCourse.status.in_(("published", "draft")),
                )
                .order_by(HatchCourse.updated_at.desc())
                .limit(40)
                .all()
            )

            dim_keywords = {
                "Empathy": ("empathy", "rapport", "listening"),
                "Confidence": ("confidence", "presence", "tone"),
                "Objection Handling": ("objection", "pushback", "negotiation"),
                "Clarity": ("clarity", "message", "pitch"),
                "Pacing": ("pacing", "tempo", "rhythm"),
                "Active Listening": ("listening", "discovery", "question"),
                "Closing": ("closing", "commit", "next step"),
                "Rapport": ("rapport", "trust", "relationship"),
            }

            if cur_avg:
                weak_dims = sorted(cur_avg.keys(), key=lambda d: cur_avg.get(d, 100))[:3]
            elif deltas:
                weak_dims = sorted(deltas.keys(), key=lambda d: deltas.get(d, 0))[:3]

            used_course_ids: set[str] = set()
            for dim in weak_dims:
                keys = dim_keywords.get(dim, (dim.lower(),))
                for course in courses:
                    cid = str(course.id)
                    if cid in used_course_ids:
                        continue
                    title_l = (course.title or "").lower()
                    aud = (course.library_audience or "").lower()
                    if any(k in title_l or k in aud for k in keys):
                        used_course_ids.add(cid)
                        pct = int(cur_avg.get(dim, 50)) if cur_avg else 50
                        course_recs.append(
                            RepCourseRecRow(
                                course_id=cid,
                                title=(course.title or "Training course")[:200],
                                reason=f"Targets {dim} — team avg focus area (score ~{pct})",
                            )
                        )
                        break

            for course in courses:
                if len(course_recs) >= 3:
                    break
                cid = str(course.id)
                if cid in used_course_ids:
                    continue
                used_course_ids.add(cid)
                course_recs.append(
                    RepCourseRecRow(
                        course_id=cid,
                        title=(course.title or "Training course")[:200],
                        reason="Recommended from your library catalog",
                    )
                )

        return RepSkillAnalyticsResponse(
            sessions=sessions_out,
            deltas=deltas,
            trend=trend,
            course_recs=course_recs[:3],
        )

    def get_module_analytics(
        self,
        organization_id: UUID,
        module_id: str,
        viewer_id: UUID,
        viewer_role: str,
        days: int = 30,
    ) -> Optional[ModuleAnalyticsResponse]:
        """Per-module analytics for the workspace module detail modal."""
        try:
            mid = UUID(module_id)
        except ValueError:
            return None

        with get_db_session() as db:
            module = db.query(HatchModule).filter(HatchModule.id == mid).first()
            if not module:
                return None

            course = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.id == module.course_id,
                    HatchCourse.organization_id == organization_id,
                )
                .first()
            )
            if not course:
                return None

            allowed = _scoped_rep_user_ids(db, organization_id, viewer_id, viewer_role)
            bundle = _load_org_monitoring_bundle(db, organization_id)

            progress_ids: list[UUID] = []
            for enrollment in bundle.enrollments:
                if enrollment.course_id != module.course_id:
                    continue
                if allowed is not None and enrollment.user_id not in allowed:
                    continue
                for p in bundle.progress_by_enrollment.get(enrollment.id, []):
                    if p.module_id == mid:
                        progress_ids.append(p.id)

            quiz_attempts: list[HatchQuizAttempt] = []
            call_attempts: list[HatchCallAttempt] = []
            if progress_ids:
                quiz_attempts = (
                    db.query(HatchQuizAttempt)
                    .filter(HatchQuizAttempt.module_progress_id.in_(progress_ids))
                    .order_by(HatchQuizAttempt.created_at.desc())
                    .limit(40)
                    .all()
                )
                call_attempts = (
                    db.query(HatchCallAttempt)
                    .filter(HatchCallAttempt.module_progress_id.in_(progress_ids))
                    .order_by(HatchCallAttempt.created_at.desc())
                    .limit(40)
                    .all()
                )

            return _build_module_analytics_from_bundle(
                bundle,
                module,
                course,
                days,
                allowed,
                quiz_attempts,
                call_attempts,
            )

    def update_module_health(
        self,
        organization_id: UUID,
        module_id: str,
        health_status: str,
    ) -> bool:
        """Persist manager health override on module metadata."""
        if health_status not in ("on_track", "at_risk", "behind"):
            return False
        try:
            mid = UUID(module_id)
        except ValueError:
            return False

        with get_db_session() as db:
            module = db.query(HatchModule).filter(HatchModule.id == mid).first()
            if not module:
                return False

            course = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.id == module.course_id,
                    HatchCourse.organization_id == organization_id,
                )
                .first()
            )
            if not course:
                return False

            meta = (
                dict(module.module_metadata or {})
                if isinstance(module.module_metadata, dict)
                else {}
            )
            meta["workspace_health_status"] = health_status
            module.module_metadata = meta
            db.add(module)
            db.commit()
            return True

    def list_rep_flags(self, organization_id: UUID, admin_id: UUID) -> RepFlagsListResponse:
        with get_db_session() as db:
            rows = (
                db.query(RepFlag)
                .filter(
                    RepFlag.organization_id == organization_id,
                    RepFlag.admin_id == admin_id,
                    RepFlag.resolved.is_(False),
                )
                .all()
            )
            return RepFlagsListResponse(flagged_rep_ids=[str(r.rep_id) for r in rows])

    def create_rep_flag(
        self, organization_id: UUID, admin_id: UUID, rep_id: str, reason: str = "coaching"
    ) -> RepFlag:
        with get_db_session() as db:
            existing = (
                db.query(RepFlag)
                .filter(
                    RepFlag.organization_id == organization_id,
                    RepFlag.admin_id == admin_id,
                    RepFlag.rep_id == rep_id,
                    RepFlag.resolved.is_(False),
                )
                .first()
            )
            if existing:
                return existing
            row = RepFlag(
                organization_id=organization_id,
                admin_id=admin_id,
                rep_id=rep_id,
                reason=reason or "coaching",
            )
            db.add(row)
            db.commit()
            db.refresh(row)
            return row
