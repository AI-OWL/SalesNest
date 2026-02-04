"""
Hatch Admin Monitoring Service - Business logic for monitoring rep progress
"""

import logging
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.profiles import Profile

from .monitoring_schemas import (
    AllRepsProgressResponse,
    ModuleProgressSummary,
    RepDetailedProgress,
    RepProgressSummary,
)

logger = logging.getLogger(__name__)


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
                profile = (
                    db.query(Profile).filter(Profile.id == enrollment.user_id).first()
                )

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
                completed_count = sum(
                    1 for p in all_progress if p.status == "completed"
                )
                total_modules = len(modules)
                progress_pct = (
                    (completed_count / total_modules * 100) if total_modules > 0 else 0
                )

                if enrollment.status == "completed":
                    total_completed += 1
                if enrollment.status == "graduated":
                    total_graduated += 1

                reps.append(
                    RepProgressSummary(
                        user_id=enrollment.user_id,
                        full_name=profile.full_name if profile else None,
                        email=profile.email if profile else None,
                        enrollment_status=enrollment.status,
                        enrolled_at=enrollment.enrolled_at,
                        completed_modules=completed_count,
                        total_modules=total_modules,
                        progress_percent=round(progress_pct, 1),
                    )
                )

            return AllRepsProgressResponse(
                reps=reps,
                total_enrolled=len(enrollments),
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
                blocks_total = len(m.content_blocks) if m.content_blocks else 0
                blocks_completed = len(p.content_blocks_completed) if p else 0
                if p and p.status == "completed":
                    completed_count += 1
                if p:
                    total_time += p.time_spent_seconds or 0

                module_summaries.append(
                    ModuleProgressSummary(
                        module_id=m.id,
                        module_title=m.title,
                        order_index=m.order_index,
                        status=p.status if p else "not_started",
                        blocks_completed=blocks_completed,
                        blocks_total=blocks_total,
                        milestone_call_passed=p.milestone_call_passed if p else None,
                        assessment_quiz_passed=p.assessment_quiz_passed if p else None,
                        time_spent_seconds=p.time_spent_seconds if p else 0,
                    )
                )

            total_modules = len(modules)
            progress_pct = (
                (completed_count / total_modules * 100) if total_modules > 0 else 0
            )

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
