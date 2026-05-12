"""
Hatch Admin Monitoring Service - Business logic for monitoring rep progress
"""

import logging
from datetime import date, timedelta
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.profiles import Profile

from .monitoring_schemas import (
    AllRepsProgressResponse,
    CompletionPoint,
    HeatmapCell,
    ModuleProgressSummary,
    RepDetailedProgress,
    RepProgressSummary,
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
    def get_all_reps_progress(self, organization_id: UUID) -> AllRepsProgressResponse:
        with get_db_session() as db:
            enrollments = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.organization_id == organization_id)
                .all()
            )

            reps = []
            total_completed = 0
            total_graduated = 0

            for enrollment in enrollments:
                profile = db.query(Profile).filter(Profile.id == enrollment.user_id).first()
                if not profile:
                    continue
                role_l = (profile.role or "").lower()
                if role_l not in ("salesrep", ""):
                    continue

                # Count modules
                modules = (
                    db.query(HatchModule)
                    .filter(HatchModule.course_id == enrollment.course_id)
                    .all()
                )
                all_progress = (
                    db.query(HatchModuleProgress)
                    .filter(HatchModuleProgress.enrollment_id == enrollment.id)
                    .all()
                )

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

    def get_rep_detailed_progress(
        self, organization_id: UUID, user_id: str
    ) -> Optional[RepDetailedProgress]:
        with get_db_session() as db:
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

    def get_team_analytics(self, organization_id: UUID, days: int = 30) -> TeamAnalyticsResponse:
        """Charts + heatmap data for owner team progress UI."""
        days = max(7, min(days, 90))
        today = date.today()
        summary = self.get_all_reps_progress(organization_id)
        reps = summary.reps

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
        completion_over_time: list[CompletionPoint] = []
        total_assigned_modules = 0
        completed_dates: list[date] = []

        with get_db_session() as db:
            enrollments = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.organization_id == organization_id)
                .all()
            )
            for en in enrollments[:40]:
                profile = db.query(Profile).filter(Profile.id == en.user_id).first()
                if not profile:
                    continue
                role_l = (profile.role or "").lower()
                if role_l not in ("salesrep", ""):
                    continue
                modules = (
                    db.query(HatchModule)
                    .filter(HatchModule.course_id == en.course_id)
                    .order_by(HatchModule.order_index)
                    .all()
                )
                modules_published = max(modules_published, len(modules))
                total_assigned_modules += len(modules)
                prog_rows = (
                    db.query(HatchModuleProgress)
                    .filter(HatchModuleProgress.enrollment_id == en.id)
                    .all()
                )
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
                            user_id=str(en.user_id),
                            rep_name=rep_name,
                            score=score,
                            status=status,
                            end_of_module_voice_enabled=ven,
                            voice_practice_passed=vpass,
                            voice_practice_attempts=vatt,
                            voice_practice_last_score=vscore,
                        )
                    )

        # Real cumulative completion trend from module completion timestamps (no synthetic ramp).
        completed_dates.sort()
        completed_running = 0
        idx = 0
        for i in range(days - 1, -1, -1):
            d = today - timedelta(days=i)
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
