"""
Hatch Placement Service - Business logic for the placement assessment system.

Follows the get_db_session() pattern from hatch_admin/service.py.
No constructor args — each method opens its own DB session.
"""

import logging
from datetime import datetime
from typing import Dict, List, Optional, Tuple
from uuid import UUID

from app.database import get_db_session
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_placement_attempts import HatchPlacementAttempt
from app.models.hatch_placement_config import HatchPlacementConfig
from app.models.profiles import Profile

from .schemas import (
    AdminPlacementResultRow,
    AdminPlacementResultsResponse,
    PlacementAttemptResponse,
    PlacementCompleteResponse,
    PlacementConfigResponse,
    PlacementResultsModuleEntry,
    PlacementResultsResponse,
    QuizSubmitResponse,
)

logger = logging.getLogger(__name__)


class PlacementService:
    # ------------------------------------------------------------------ #
    #  AUTH HELPERS
    # ------------------------------------------------------------------ #

    def require_admin(self, user_id: str) -> Profile:
        """Verify user is an admin. Returns profile."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")
            if profile.role not in ("admin",):
                raise PermissionError("Only admins can manage placement configuration")
            if not profile.organization_id:
                raise ValueError("User has no organization")
            return profile

    def get_user_profile(self, user_id: str) -> Profile:
        """Get a user's profile. Raises ValueError if not found."""
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise ValueError("Profile not found")
            if not profile.organization_id:
                raise ValueError("User has no organization")
            return profile

    # ------------------------------------------------------------------ #
    #  CONFIG
    # ------------------------------------------------------------------ #

    def get_config(
        self, organization_id: UUID, course_id: Optional[UUID] = None
    ) -> Optional[PlacementConfigResponse]:
        """Get placement config. If course_id not provided, gets first config for org."""
        with get_db_session() as db:
            query = db.query(HatchPlacementConfig).filter(
                HatchPlacementConfig.organization_id == organization_id,
            )
            if course_id:
                query = query.filter(HatchPlacementConfig.course_id == course_id)
            config = query.first()
            if not config:
                return None
            return PlacementConfigResponse.model_validate(config)

    def upsert_config(
        self, organization_id: UUID, data: dict
    ) -> PlacementConfigResponse:
        """Create or update placement config for the organization's course."""
        with get_db_session() as db:
            # Find the org's published course if no course_id provided
            course_id = data.pop("course_id", None)
            if not course_id:
                course = (
                    db.query(HatchCourse)
                    .filter(
                        HatchCourse.organization_id == organization_id,
                        HatchCourse.status == "published",
                    )
                    .first()
                )
                if not course:
                    # Fall back to any course
                    course = (
                        db.query(HatchCourse)
                        .filter(HatchCourse.organization_id == organization_id)
                        .first()
                    )
                if not course:
                    raise ValueError("No course found for this organization")
                course_id = course.id

            existing = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.course_id == course_id,
                    HatchPlacementConfig.organization_id == organization_id,
                )
                .first()
            )

            if existing:
                for key, value in data.items():
                    if value is not None and hasattr(existing, key):
                        setattr(existing, key, value)
                db.flush()
                return PlacementConfigResponse.model_validate(existing)
            else:
                config = HatchPlacementConfig(
                    course_id=course_id,
                    organization_id=organization_id,
                    **{k: v for k, v in data.items() if v is not None},
                )
                db.add(config)
                db.flush()
                return PlacementConfigResponse.model_validate(config)

    def set_never_skip_modules(
        self, organization_id: UUID, module_ids: List[str]
    ) -> PlacementConfigResponse:
        """Set the list of modules that can never be skipped."""
        with get_db_session() as db:
            config = (
                db.query(HatchPlacementConfig)
                .filter(HatchPlacementConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                raise ValueError("Placement config not found. Create it first.")
            config.never_skip_module_ids = module_ids
            db.flush()
            return PlacementConfigResponse.model_validate(config)

    def set_generated_content(
        self,
        organization_id: UUID,
        quiz_questions: List[dict],
        call_scenarios: List[dict],
    ) -> PlacementConfigResponse:
        """Store AI-generated quiz questions and call scenarios."""
        with get_db_session() as db:
            config = (
                db.query(HatchPlacementConfig)
                .filter(HatchPlacementConfig.organization_id == organization_id)
                .first()
            )
            if not config:
                raise ValueError("Placement config not found. Create it first.")
            config.quiz_questions = quiz_questions
            config.call_scenarios = call_scenarios
            db.flush()
            return PlacementConfigResponse.model_validate(config)

    # ------------------------------------------------------------------ #
    #  ATTEMPT LIFECYCLE
    # ------------------------------------------------------------------ #

    def get_attempt(self, user_id: str) -> Optional[PlacementAttemptResponse]:
        """Get the current placement attempt for a user's active enrollment."""
        with get_db_session() as db:
            enrollment = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.status.in_(["enrolled", "in_progress"]),
                )
                .first()
            )
            if not enrollment:
                return None

            attempt = (
                db.query(HatchPlacementAttempt)
                .filter(HatchPlacementAttempt.enrollment_id == enrollment.id)
                .first()
            )
            if not attempt:
                return None
            return PlacementAttemptResponse.model_validate(attempt)

    def start_attempt(
        self, enrollment_id: str, user_id: str
    ) -> PlacementAttemptResponse:
        """Start a new placement attempt for an enrollment."""
        with get_db_session() as db:
            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == enrollment_id)
                .first()
            )
            if not enrollment:
                raise ValueError("Enrollment not found")
            if str(enrollment.user_id) != user_id:
                raise PermissionError("Not your enrollment")

            existing = (
                db.query(HatchPlacementAttempt)
                .filter(HatchPlacementAttempt.enrollment_id == enrollment_id)
                .first()
            )
            if existing:
                raise ValueError(
                    "Placement attempt already exists for this enrollment."
                )

            attempt = HatchPlacementAttempt(
                enrollment_id=enrollment.id,
                user_id=enrollment.user_id,
                status="in_progress",
                started_at=datetime.utcnow(),
            )
            db.add(attempt)
            db.flush()
            return PlacementAttemptResponse.model_validate(attempt)

    def submit_quiz(
        self, attempt_id: str, answers: List[dict], user_id: str
    ) -> QuizSubmitResponse:
        """Score quiz answers and update the attempt."""
        with get_db_session() as db:
            attempt = (
                db.query(HatchPlacementAttempt)
                .filter(HatchPlacementAttempt.id == attempt_id)
                .first()
            )
            if not attempt:
                raise ValueError("Placement attempt not found.")
            if str(attempt.user_id) != user_id:
                raise PermissionError("Not your placement attempt")
            if attempt.quiz_submitted:
                raise ValueError("Quiz already submitted.")

            # Get quiz questions from config
            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == attempt.enrollment_id)
                .first()
            )
            config = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.organization_id == enrollment.organization_id,
                )
                .first()
            )
            if not config or not config.quiz_questions:
                raise ValueError("No quiz questions configured.")

            quiz_questions = config.quiz_questions

            # Score each answer
            scored_answers = []
            for ans in answers:
                q_index = ans["question_index"]
                selected = ans["selected"]
                if q_index < 0 or q_index >= len(quiz_questions):
                    continue
                question = quiz_questions[q_index]
                correct = selected == question["correct_index"]
                scored_answers.append(
                    {
                        "question_index": q_index,
                        "selected": selected,
                        "correct": correct,
                    }
                )

            # Compute overall quiz score
            total_correct = sum(1 for a in scored_answers if a["correct"])
            total_questions = len(scored_answers)
            quiz_score = total_correct / total_questions if total_questions > 0 else 0.0

            # Compute per-module quiz scores
            module_correct: Dict[str, int] = {}
            module_total: Dict[str, int] = {}
            for ans in scored_answers:
                question = quiz_questions[ans["question_index"]]
                for module_id in question.get("module_ids", []):
                    module_total[module_id] = module_total.get(module_id, 0) + 1
                    if ans["correct"]:
                        module_correct[module_id] = (
                            module_correct.get(module_id, 0) + 1
                        )

            module_scores = {}
            for mid in module_total:
                module_scores[mid] = module_correct.get(mid, 0) / module_total[mid]

            # Persist
            attempt.quiz_submitted = True
            attempt.quiz_answers = scored_answers
            attempt.quiz_score = quiz_score
            attempt.quiz_module_scores = module_scores
            db.flush()

            return QuizSubmitResponse(
                quiz_score=quiz_score,
                quiz_module_scores=module_scores,
                total_correct=total_correct,
                total_questions=total_questions,
            )

    def record_call_result(
        self,
        attempt_id: str,
        scenario_index: int,
        training_session_id: str,
        score: float,
        objectives_met: dict,
        module_scores: Dict[str, float],
        user_id: str,
    ) -> dict:
        """Record the result of a completed placement call."""
        with get_db_session() as db:
            attempt = (
                db.query(HatchPlacementAttempt)
                .filter(HatchPlacementAttempt.id == attempt_id)
                .first()
            )
            if not attempt:
                raise ValueError("Placement attempt not found.")
            if str(attempt.user_id) != user_id:
                raise PermissionError("Not your placement attempt")

            result_entry = {
                "scenario_index": scenario_index,
                "training_session_id": training_session_id,
                "score": score,
                "objectives_met": objectives_met,
                "module_scores": module_scores,
            }

            call_results = list(attempt.call_results or [])
            # Replace if scenario_index already exists (retry)
            call_results = [
                r for r in call_results if r["scenario_index"] != scenario_index
            ]
            call_results.append(result_entry)
            call_results.sort(key=lambda r: r["scenario_index"])

            attempt.call_results = call_results
            attempt.calls_completed = len(call_results)
            db.flush()

            # Get total calls from config
            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == attempt.enrollment_id)
                .first()
            )
            config = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.organization_id == enrollment.organization_id,
                )
                .first()
            )
            total_calls = len(config.call_scenarios) if config and config.call_scenarios else 3

            return {
                "scenario_index": scenario_index,
                "score": score,
                "objectives_met": objectives_met,
                "module_scores": module_scores,
                "calls_completed": attempt.calls_completed,
                "total_calls": total_calls,
            }

    def complete_placement(
        self, attempt_id: str, user_id: str
    ) -> PlacementCompleteResponse:
        """Finalize placement: combine scores, determine skips, create progress records."""
        with get_db_session() as db:
            attempt = (
                db.query(HatchPlacementAttempt)
                .filter(HatchPlacementAttempt.id == attempt_id)
                .first()
            )
            if not attempt:
                raise ValueError("Placement attempt not found.")
            if str(attempt.user_id) != user_id:
                raise PermissionError("Not your placement attempt")
            if attempt.status == "completed":
                raise ValueError("Placement already completed.")

            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == attempt.enrollment_id)
                .first()
            )
            config = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.organization_id == enrollment.organization_id,
                )
                .first()
            )
            if not config:
                raise ValueError("Placement config not found.")

            # Get all course modules
            modules = (
                db.query(HatchModule)
                .filter(HatchModule.course_id == enrollment.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            all_module_ids = [str(m.id) for m in modules]

            # Combine quiz and call scores
            quiz_scores = attempt.quiz_module_scores or {}
            call_scores = self._aggregate_call_module_scores(
                attempt.call_results or []
            )
            never_skip = set(config.never_skip_module_ids or [])
            threshold = config.placement_threshold

            # Weighting: 40% quiz, 60% calls
            overall_scores: Dict[str, float] = {}
            for mid in all_module_ids:
                q_score = quiz_scores.get(mid)
                c_score = call_scores.get(mid)

                if q_score is not None and c_score is not None:
                    overall_scores[mid] = q_score * 0.4 + c_score * 0.6
                elif q_score is not None:
                    overall_scores[mid] = q_score
                elif c_score is not None:
                    overall_scores[mid] = c_score
                else:
                    overall_scores[mid] = 0.0

            # Determine which modules to skip
            skipped = []
            for mid in all_module_ids:
                if mid in never_skip:
                    continue
                if overall_scores.get(mid, 0.0) >= threshold:
                    skipped.append(mid)

            # Persist attempt results
            attempt.overall_module_scores = overall_scores
            attempt.skipped_module_ids = skipped
            attempt.status = "completed"
            attempt.completed_at = datetime.utcnow()

            # Update enrollment
            enrollment.placement_completed = True
            enrollment.placement_attempt_id = attempt.id

            # Create module progress records for placed-out modules
            for mid in skipped:
                existing_progress = (
                    db.query(HatchModuleProgress)
                    .filter(
                        HatchModuleProgress.enrollment_id == enrollment.id,
                        HatchModuleProgress.module_id == mid,
                    )
                    .first()
                )
                if existing_progress:
                    existing_progress.placed_out = True
                    existing_progress.status = "completed"
                    existing_progress.completed_at = datetime.utcnow()
                else:
                    progress = HatchModuleProgress(
                        enrollment_id=enrollment.id,
                        module_id=mid,
                        status="completed",
                        placed_out=True,
                        completed_at=datetime.utcnow(),
                    )
                    db.add(progress)

            db.flush()

            return PlacementCompleteResponse(
                overall_module_scores=overall_scores,
                skipped_module_ids=skipped,
                skipped_module_count=len(skipped),
                total_modules=len(all_module_ids),
                placement_threshold=threshold,
            )

    # ------------------------------------------------------------------ #
    #  RESULTS
    # ------------------------------------------------------------------ #

    def get_results(self, user_id: str) -> Optional[PlacementResultsResponse]:
        """Get placement results for a user's current enrollment."""
        with get_db_session() as db:
            enrollment = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.placement_completed == True,  # noqa: E712
                )
                .order_by(HatchEnrollment.created_at.desc())
                .first()
            )
            if not enrollment:
                return None

            attempt = (
                db.query(HatchPlacementAttempt)
                .filter(HatchPlacementAttempt.enrollment_id == enrollment.id)
                .first()
            )
            if not attempt:
                return None

            # Get config for threshold and never-skip
            config = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.organization_id == enrollment.organization_id,
                )
                .first()
            )
            threshold = config.placement_threshold if config else 0.8
            never_skip = set(config.never_skip_module_ids or []) if config else set()

            # Get modules
            modules = (
                db.query(HatchModule)
                .filter(HatchModule.course_id == enrollment.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )

            overall_scores = attempt.overall_module_scores or {}
            skipped_ids = set(attempt.skipped_module_ids or [])

            module_entries = []
            for m in modules:
                mid = str(m.id)
                module_entries.append(
                    PlacementResultsModuleEntry(
                        module_id=mid,
                        title=m.title,
                        score=overall_scores.get(mid),
                        threshold=threshold,
                        skipped=mid in skipped_ids,
                        never_skippable=mid in never_skip,
                    )
                )

            return PlacementResultsResponse(
                attempt=PlacementAttemptResponse.model_validate(attempt),
                modules=module_entries,
            )

    def get_admin_results(
        self, organization_id: UUID
    ) -> AdminPlacementResultsResponse:
        """Get all placement results for an organization."""
        with get_db_session() as db:
            attempts = (
                db.query(HatchPlacementAttempt)
                .join(
                    HatchEnrollment,
                    HatchEnrollment.id == HatchPlacementAttempt.enrollment_id,
                )
                .filter(HatchEnrollment.organization_id == organization_id)
                .all()
            )

            # Get total modules for the org's course
            course = (
                db.query(HatchCourse)
                .filter(HatchCourse.organization_id == organization_id)
                .first()
            )
            total_modules = 0
            if course:
                total_modules = (
                    db.query(HatchModule)
                    .filter(HatchModule.course_id == course.id)
                    .count()
                )

            rows = []
            for attempt in attempts:
                profile = (
                    db.query(Profile)
                    .filter(Profile.id == attempt.user_id)
                    .first()
                )
                rows.append(
                    AdminPlacementResultRow(
                        user_id=str(attempt.user_id),
                        user_name=profile.full_name if profile else "Unknown",
                        user_email=profile.email if profile else "",
                        attempt_id=str(attempt.id),
                        status=attempt.status,
                        quiz_score=attempt.quiz_score,
                        calls_completed=attempt.calls_completed,
                        skipped_count=len(attempt.skipped_module_ids or []),
                        total_modules=total_modules,
                        completed_at=attempt.completed_at,
                    )
                )

            return AdminPlacementResultsResponse(
                results=rows,
                total_count=len(rows),
            )

    # ------------------------------------------------------------------ #
    #  HELPERS
    # ------------------------------------------------------------------ #

    @staticmethod
    def _aggregate_call_module_scores(
        call_results: List[dict],
    ) -> Dict[str, float]:
        """Average per-module scores across all calls."""
        module_totals: Dict[str, float] = {}
        module_counts: Dict[str, int] = {}

        for result in call_results:
            for mid, score in result.get("module_scores", {}).items():
                module_totals[mid] = module_totals.get(mid, 0.0) + score
                module_counts[mid] = module_counts.get(mid, 0) + 1

        return {
            mid: module_totals[mid] / module_counts[mid] for mid in module_totals
        }
