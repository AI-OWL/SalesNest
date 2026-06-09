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
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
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
    MemberAnalyticsSliceResponse,
    ModuleProgressSummary,
    RepCourseRecRow,
    RepDetailedProgress,
    RepFlagsListResponse,
    RepProgressSummary,
    RepSkillAnalyticsResponse,
    RepSkillSessionRow,
    ScoreBucket,
    TeamAnalyticsResponse,
)

logger = logging.getLogger(__name__)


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
        email=profile.email if profile else None,
        enrollment_status=enrollment.status,
        enrolled_at=enrollment.enrolled_at,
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


def _load_org_monitoring_bundle(db, organization_id: UUID) -> _OrgMonitoringBundle:
    """Bulk-load org monitoring data in a fixed number of queries (no N+1)."""
    enrollments = (
        db.query(HatchEnrollment).filter(HatchEnrollment.organization_id == organization_id).all()
    )
    if not enrollments:
        return _OrgMonitoringBundle([], {}, {}, {})

    user_ids = list({e.user_id for e in enrollments})
    profiles = db.query(Profile).filter(Profile.id.in_(user_ids)).all()
    profiles_by_user = {p.id: p for p in profiles}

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
    )


def _scoped_rep_user_ids(
    db, organization_id: UUID, viewer_id: UUID, viewer_role: str
) -> Optional[set[UUID]]:
    """
    None = owner may see all sales-rep enrollments in the org.
    Set = admin/manager may only see reps they invited (accepted email invites).
    """
    role_l = (viewer_role or "").lower()
    if role_l in ("owner", "superadmin"):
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
        role_l = (profile.role or "").lower()
        if role_l not in ("salesrep", ""):
            continue
        yield enrollment, profile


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
        rep_name = profile.full_name or profile.email or "Rep"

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
            heatmap.append(
                HeatmapCell(
                    module_id=str(m.id),
                    module_title=m.title,
                    user_id=str(enrollment.user_id),
                    rep_name=rep_name,
                    score=score,
                    status=status,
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
            q = q.filter(func.lower(Profile.role).in_(("salesrep", "")))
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
                        email=profile.email,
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
            return AnalyticsOverviewResponse(
                reps=reps_resp.reps,
                total_enrolled=reps_resp.total_enrolled,
                total_completed=reps_resp.total_completed,
                total_graduated=reps_resp.total_graduated,
                completion_over_time=team.completion_over_time,
                score_distribution=team.score_distribution,
                heatmap=team.heatmap,
                modules_published=team.modules_published,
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

            detail = RepDetailedProgress(
                user_id=enrollment.user_id,
                full_name=profile.full_name if profile else None,
                email=profile.email if profile else None,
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

            return RepDetailedProgress(
                user_id=enrollment.user_id,
                full_name=profile.full_name if profile else None,
                email=profile.email if profile else None,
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
            return _build_team_analytics_from_bundle(bundle, reps_resp.reps, window, allowed)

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
                role_l = (profile.role or "").lower()
                if role_l not in ("salesrep", ""):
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
