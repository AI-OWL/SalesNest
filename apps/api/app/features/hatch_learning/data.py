"""
Hatch Learning Data Access Layer
"""

import logging
from datetime import datetime, timezone
from typing import Optional, Tuple, Union
from uuid import UUID

from sqlalchemy import case
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.hatch_call_attempts import HatchCallAttempt
from app.features.auth.store_access import active_org_id
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.hatch_time_events import HatchTimeEvent
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

_ACTIVE_ENROLLMENT_STATUSES = ("enrolled", "in_progress", "completed")
_VISIBLE_ENROLLMENT_STATUSES = ("enrolled", "in_progress", "completed", "graduated")


class AmbiguousEnrollmentError(ValueError):
    """Learner has multiple active enrollments but the caller omitted course scope."""

    def __init__(self, count: int):
        self.count = count
        super().__init__(
            "Multiple active course enrollments; pass enrollment_id or course_id "
            f"(found {count})."
        )


class HatchLearningData:
    def __init__(self, db: Session):
        self.db = db

    # --- Enrollment ---

    def list_active_enrollments(self, user_id: str) -> list[HatchEnrollment]:
        """All non-graduated enrollments, most relevant first (in_progress → enrolled → completed)."""
        return (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.status.in_(list(_ACTIVE_ENROLLMENT_STATUSES)),
            )
            .options(joinedload(HatchEnrollment.course))
            .order_by(
                case(
                    (HatchEnrollment.status == "in_progress", 0),
                    (HatchEnrollment.status == "enrolled", 1),
                    else_=2,
                ),
                HatchEnrollment.updated_at.desc(),
                HatchEnrollment.created_at.desc(),
            )
            .all()
        )

    def get_active_enrollment(self, user_id: str) -> Optional[HatchEnrollment]:
        """Legacy primary enrollment (most relevant active row).

        Do not use for course-scoped features (progress, capstone, graduate, arena).
        Prefer ``resolve_enrollment`` with ``course_id`` / ``enrollment_id``. Soft
        surfaces (leaderboard cohort, optional nudges) may use this when a single
        representative enrollment is acceptable.
        """
        rows = self.list_active_enrollments(user_id)
        return rows[0] if rows else None

    def resolve_enrollment(
        self,
        user_id: str,
        *,
        enrollment_id: Optional[UUID] = None,
        course_id: Optional[UUID] = None,
        allow_ambiguous_primary: bool = False,
    ) -> Optional[HatchEnrollment]:
        """Resolve enrollment for multi-course learners (id → course → unique active).

        ``enrollment_id`` and ``course_id`` both include graduated rows so scoped
        progress / capstone / graduate calls stay consistent. Unscoped resolution
        still prefers active enrollments only.

        When neither id nor course is provided and the learner has more than one
        active enrollment, raises ``AmbiguousEnrollmentError`` unless
        ``allow_ambiguous_primary`` is True (soft/dashboard surfaces only).
        """
        if enrollment_id is not None:
            enrollment = self.get_enrollment_by_id(enrollment_id)
            if (
                enrollment
                and str(enrollment.user_id) == str(user_id)
                and enrollment.status in _VISIBLE_ENROLLMENT_STATUSES
            ):
                return enrollment
            return None
        if course_id is not None:
            return self.get_enrollment_for_course(user_id, course_id)

        actives = self.list_active_enrollments(user_id)
        if not actives:
            return None
        if len(actives) == 1:
            return actives[0]
        if allow_ambiguous_primary:
            return actives[0]
        raise AmbiguousEnrollmentError(len(actives))

    def get_active_enrollment_for_course(
        self, user_id: str, course_id: UUID
    ) -> Optional[HatchEnrollment]:
        """Active (non-graduated) enrollment for this user on the given course."""
        return (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.course_id == course_id,
                HatchEnrollment.status.in_(list(_ACTIVE_ENROLLMENT_STATUSES)),
            )
            .options(joinedload(HatchEnrollment.course))
            .order_by(HatchEnrollment.updated_at.desc())
            .first()
        )

    def get_enrollment_for_course(self, user_id: str, course_id: UUID) -> Optional[HatchEnrollment]:
        """Visible enrollment for this user on the course, including graduated.

        Prefer an active row when both somehow exist; otherwise return the
        graduated (or other visible) row so ``course_id`` resolution matches
        ``enrollment_id``.
        """
        active = self.get_active_enrollment_for_course(user_id, course_id)
        if active:
            return active
        return (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.course_id == course_id,
                HatchEnrollment.status.in_(list(_VISIBLE_ENROLLMENT_STATUSES)),
            )
            .options(joinedload(HatchEnrollment.course))
            .order_by(HatchEnrollment.updated_at.desc(), HatchEnrollment.created_at.desc())
            .first()
        )

    def get_enrollment_by_id(self, enrollment_id: UUID) -> Optional[HatchEnrollment]:
        return (
            self.db.query(HatchEnrollment)
            .filter(HatchEnrollment.id == enrollment_id)
            .options(joinedload(HatchEnrollment.course))
            .first()
        )

    def list_user_enrollments(self, user_id: str) -> list[HatchEnrollment]:
        """All enrollments visible on rep home / programs (newest activity first).

        Includes graduated rows so completed paths appear under “Your programs”.
        Excludes only invalid legacy statuses (e.g. manual SQL ``not_started`` on enrollments).
        """
        return (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.status.in_(list(_VISIBLE_ENROLLMENT_STATUSES)),
            )
            .options(joinedload(HatchEnrollment.course))
            .order_by(HatchEnrollment.updated_at.desc())
            .all()
        )

    def get_profile(self, user_id: str) -> Optional[Profile]:
        return self.db.query(Profile).filter(Profile.id == user_id).first()

    def get_any_enrollment_for_course(
        self, user_id: str, course_id: UUID
    ) -> Optional[HatchEnrollment]:
        """Any enrollment row for this user on the course (newest activity first)."""
        return (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.course_id == course_id,
            )
            .options(joinedload(HatchEnrollment.course))
            .order_by(HatchEnrollment.updated_at.desc(), HatchEnrollment.created_at.desc())
            .first()
        )

    def reactivate_enrollment(
        self,
        enrollment: HatchEnrollment,
        *,
        course_version: Optional[str] = None,
    ) -> HatchEnrollment:
        """Reopen a graduated/non-active enrollment without inserting a second row.

        Clears ``graduated_at``. Status is derived only from current required-module
        progress (not a stale ``completed_at``): if every required module is completed,
        restores ``status=completed``; otherwise ``status=enrolled`` and clears
        ``completed_at`` so graduation cannot skip unfinished work.
        """
        now = datetime.now(timezone.utc)
        enrollment.graduated_at = None
        enrollment.updated_at = now
        if course_version is not None:
            enrollment.course_version = course_version

        if self.required_modules_completed(enrollment):
            enrollment.status = "completed"
            if enrollment.completed_at is None:
                enrollment.completed_at = now
        else:
            enrollment.status = "enrolled"
            enrollment.completed_at = None

        self.db.flush()
        return enrollment

    def required_modules_completed(self, enrollment: HatchEnrollment) -> bool:
        """True when every required module for the enrollment's course is completed.

        Courses with no required modules are treated as complete (vacuous truth),
        matching module-completion checks that use ``required_ids.issubset(...)``.
        """
        modules = self.get_course_modules(enrollment.course_id)
        required_ids = {str(m.id) for m in modules if m.is_required}
        if not required_ids:
            return True
        completed_ids = {
            str(p.module_id)
            for p in self.get_all_module_progress(enrollment.id)
            if (p.status or "").lower() == "completed"
        }
        return required_ids.issubset(completed_ids)

    def refresh_stale_completion(
        self,
        enrollment: HatchEnrollment,
        *,
        modules: Optional[list] = None,
        progress_rows: Optional[list] = None,
    ) -> HatchEnrollment:
        """Downgrade ``completed`` when required modules are no longer all done.

        Curriculum changes (new required modules) can leave ``status=completed`` /
        ``completed_at`` stale. Progress endpoints must not trust those fields.
        Graduated rows are left alone — reopening those requires admin assign.

        Optional ``modules`` / ``progress_rows`` avoid extra queries when the
        caller already loaded them (e.g. list enrollments).
        """
        if enrollment.status != "completed":
            return enrollment

        if modules is None:
            modules = self.get_course_modules(enrollment.course_id)
        required_ids = {str(m.id) for m in modules if m.is_required}
        if not required_ids:
            return enrollment

        if progress_rows is None:
            progress_rows = self.get_all_module_progress(enrollment.id)
        completed_ids = {
            str(p.module_id) for p in progress_rows if (p.status or "").lower() == "completed"
        }
        if required_ids.issubset(completed_ids):
            return enrollment

        enrollment.status = "enrolled"
        enrollment.completed_at = None
        enrollment.updated_at = datetime.now(timezone.utc)
        self.db.flush()
        return enrollment

    def try_create_enrollment(
        self,
        *,
        user_id: Union[UUID, str],
        organization_id: UUID,
        course_id: UUID,
        course_version: str,
    ) -> Tuple[HatchEnrollment, bool]:
        """Insert an enrollment row; on unique (user_id, course_id) race, return existing.

        Uses a savepoint so a conflict does not poison the outer transaction.
        Returns ``(enrollment, created)`` where ``created`` is False when the row
        already existed (IntegrityError).
        """
        enrollment = HatchEnrollment(
            user_id=user_id,
            organization_id=organization_id,
            course_id=course_id,
            course_version=course_version,
            status="enrolled",
        )
        try:
            with self.db.begin_nested():
                self.db.add(enrollment)
                self.db.flush()
            return enrollment, True
        except IntegrityError:
            existing = self.get_any_enrollment_for_course(user_id, course_id)
            if existing is None:
                raise
            logger.info(
                "Enrollment race for user %s course %s — reusing row %s",
                user_id,
                course_id,
                existing.id,
            )
            return existing, False

    def ensure_enrollment_for_course(
        self,
        user_id: str,
        course_id: UUID,
        organization_id: UUID,
        *,
        reactivate: bool = False,
    ) -> Optional[HatchEnrollment]:
        """
        Ensure the user has an enrollment for the course (org members only).

        Never inserts a second row for the same (user_id, course_id).

        By default, graduated / other non-active rows are left untouched (returns
        ``None``) so module load / voice-assessment access cannot re-enroll a
        learner without an admin assign. Pass ``reactivate=True`` only from
        intentional reopen paths (e.g. publishing a course for ``hatch_required``
        users); admin enroll uses ``reactivate_enrollment`` directly.
        """
        existing = self.get_any_enrollment_for_course(user_id, course_id)
        if existing and existing.status in _ACTIVE_ENROLLMENT_STATUSES:
            return existing

        course = self.db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
        if not course or course.organization_id != organization_id:
            return None

        profile = self.get_profile(user_id)
        if not profile or (
            profile.organization_id != organization_id
            and active_org_id(profile, self.db) != organization_id
        ):
            return None

        cv = str(course.version or "1")

        if existing:
            if not reactivate:
                return None
            self.reactivate_enrollment(existing, course_version=cv)
            logger.info(
                "Reactivated enrollment %s for user %s on course %s (status=%s)",
                existing.id,
                user_id,
                course_id,
                existing.status,
            )
            return existing

        enrollment, created = self.try_create_enrollment(
            user_id=user_id,
            organization_id=organization_id,
            course_id=course_id,
            course_version=cv,
        )
        if not created:
            # Concurrent insert won; reuse active row. Do not reopen graduated
            # unless the caller explicitly opted into reactivation.
            if enrollment.status in _ACTIVE_ENROLLMENT_STATUSES:
                return enrollment
            if not reactivate:
                return None
            self.reactivate_enrollment(enrollment, course_version=cv)
            return enrollment

        logger.info(
            "Auto-enrolled user %s in course %s for org %s",
            user_id,
            course_id,
            organization_id,
        )
        return enrollment

    # --- Course & Modules ---

    def get_course_modules(self, course_id: UUID) -> list[HatchModule]:
        return (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .options(joinedload(HatchModule.content_blocks))
            .order_by(HatchModule.order_index)
            .all()
        )

    def get_module_by_id(self, module_id: UUID) -> Optional[HatchModule]:
        return (
            self.db.query(HatchModule)
            .filter(HatchModule.id == module_id)
            .options(joinedload(HatchModule.content_blocks))
            .first()
        )

    def get_content_block_by_id(self, block_id: UUID) -> Optional[HatchModuleContentBlock]:
        return (
            self.db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.id == block_id)
            .first()
        )

    def get_next_module(self, course_id: UUID, current_order: int) -> Optional[HatchModule]:
        return (
            self.db.query(HatchModule)
            .filter(
                HatchModule.course_id == course_id,
                HatchModule.order_index > current_order,
            )
            .order_by(HatchModule.order_index)
            .first()
        )

    # --- Module Progress ---

    def get_module_progress(
        self, enrollment_id: UUID, module_id: UUID
    ) -> Optional[HatchModuleProgress]:
        return (
            self.db.query(HatchModuleProgress)
            .filter(
                HatchModuleProgress.enrollment_id == enrollment_id,
                HatchModuleProgress.module_id == module_id,
            )
            .first()
        )

    def get_all_module_progress(self, enrollment_id: UUID) -> list[HatchModuleProgress]:
        return (
            self.db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id == enrollment_id)
            .all()
        )

    def get_modules_by_course_ids(self, course_ids: list[UUID]) -> dict[UUID, list[HatchModule]]:
        if not course_ids:
            return {}
        rows = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id.in_(course_ids))
            .order_by(HatchModule.order_index)
            .all()
        )
        grouped: dict[UUID, list[HatchModule]] = {}
        for module in rows:
            grouped.setdefault(module.course_id, []).append(module)
        return grouped

    def get_module_progress_by_enrollment_ids(
        self, enrollment_ids: list[UUID]
    ) -> dict[UUID, list[HatchModuleProgress]]:
        if not enrollment_ids:
            return {}
        rows = (
            self.db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(enrollment_ids))
            .all()
        )
        grouped: dict[UUID, list[HatchModuleProgress]] = {}
        for row in rows:
            grouped.setdefault(row.enrollment_id, []).append(row)
        return grouped

    def create_module_progress(self, enrollment_id: UUID, module_id: UUID) -> HatchModuleProgress:
        progress = HatchModuleProgress(
            enrollment_id=enrollment_id,
            module_id=module_id,
            status="not_started",
            content_blocks_completed=[],
        )
        self.db.add(progress)
        self.db.flush()
        return progress

    # --- Quiz Attempts ---

    def create_quiz_attempt(
        self,
        module_progress_id: UUID,
        quiz_type: str,
        block_id: Optional[UUID],
        answers: list,
        score: float,
        passed: bool,
        *,
        attempt_no: Optional[int] = None,
        status: Optional[str] = None,
        threshold_snapshot: Optional[float] = None,
        content_version: Optional[int] = None,
        idempotency_key: Optional[str] = None,
        per_objective: Optional[dict] = None,
        diagnosis: Optional[str] = None,
    ) -> HatchQuizAttempt:
        attempt = HatchQuizAttempt(
            module_progress_id=module_progress_id,
            quiz_type=quiz_type,
            block_id=block_id,
            answers=answers,
            score=score,
            passed=passed,
            attempt_no=attempt_no,
            status=status,
            threshold_snapshot=threshold_snapshot,
            content_version=content_version,
            idempotency_key=idempotency_key,
            per_objective=per_objective or {},
            diagnosis=diagnosis,
        )
        self.db.add(attempt)
        self.db.flush()
        return attempt

    # --- Call Attempts ---

    def create_call_attempt(
        self,
        module_progress_id: UUID,
        call_type: str,
        block_id: Optional[UUID],
        training_session_id: Optional[UUID] = None,
    ) -> HatchCallAttempt:
        attempt = HatchCallAttempt(
            module_progress_id=module_progress_id,
            call_type=call_type,
            block_id=block_id,
            training_session_id=training_session_id,
        )
        self.db.add(attempt)
        self.db.flush()
        return attempt

    def get_call_attempt(self, attempt_id: UUID) -> Optional[HatchCallAttempt]:
        return self.db.query(HatchCallAttempt).filter(HatchCallAttempt.id == attempt_id).first()

    def record_time_event(
        self,
        user_id: str,
        *,
        seconds: int,
        activity_type: str,
        module_id: UUID,
        block_id: Optional[UUID] = None,
        enrollment_id: Optional[UUID] = None,
    ) -> bool:
        enrollment = self.resolve_enrollment(
            str(user_id),
            enrollment_id=enrollment_id,
            allow_ambiguous_primary=True,
        )
        if not enrollment:
            return False
        module = self.get_module_by_id(module_id)
        if not module or str(module.course_id) != str(enrollment.course_id):
            return False
        secs = max(1, min(int(seconds), 90))
        if activity_type not in ("reading", "quiz", "voice", "practice"):
            return False
        self.db.add(
            HatchTimeEvent(
                user_id=enrollment.user_id,
                enrollment_id=enrollment.id,
                module_id=module_id,
                block_id=block_id,
                activity_type=activity_type,
                seconds=secs,
            )
        )
        progress = self.get_module_progress(enrollment.id, module_id)
        if progress is None:
            progress = self.create_module_progress(enrollment.id, module_id)
        progress.time_spent_seconds = int(progress.time_spent_seconds or 0) + secs
        self.db.flush()
        return True

    # --- Profile ---

    def set_hatch_required(self, user_id: str, required: bool) -> None:
        profile = self.get_profile(user_id)
        if profile:
            profile.hatch_required = required
            self.db.flush()
