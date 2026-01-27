"""
Hatch Learning Service - Business logic for the rep learning flow
"""

import logging
from datetime import datetime
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule

from .data import HatchLearningData
from .schemas import (
    BlockCompleteResponse,
    CallCompleteResponse,
    CallStartResponse,
    ContentBlockResponse,
    EnrollmentResponse,
    GraduateResponse,
    ModuleCompleteResponse,
    ModuleDetailResponse,
    ModuleSummary,
    ProgressOverviewResponse,
    QuizResultResponse,
)

logger = logging.getLogger(__name__)


class HatchLearningService:
    # --- Enrollment ---

    def get_enrollment(self, user_id: str) -> Optional[EnrollmentResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            modules = data.get_course_modules(enrollment.course_id)
            all_progress = data.get_all_module_progress(enrollment.id)
            progress_map = {str(p.module_id): p for p in all_progress}

            module_summaries = []
            completed_count = 0
            for m in modules:
                p = progress_map.get(str(m.id))
                blocks_total = len(m.content_blocks) if m.content_blocks else 0
                blocks_completed = len(p.content_blocks_completed) if p else 0
                progress_status = p.status if p else "not_started"
                if progress_status == "completed":
                    completed_count += 1

                module_summaries.append(
                    ModuleSummary(
                        id=m.id,
                        title=m.title,
                        description=m.description,
                        order_index=m.order_index,
                        is_required=m.is_required,
                        has_milestone_call=m.has_milestone_call,
                        has_assessment_quiz=m.has_assessment_quiz,
                        status=m.status,
                        progress_status=progress_status,
                        blocks_completed=blocks_completed,
                        blocks_total=blocks_total,
                    )
                )

            total_modules = len(modules)
            progress_percent = (completed_count / total_modules * 100) if total_modules > 0 else 0

            return EnrollmentResponse(
                id=enrollment.id,
                course_id=enrollment.course_id,
                course_title=enrollment.course.title if enrollment.course else "",
                course_description=enrollment.course.description if enrollment.course else None,
                course_version=enrollment.course_version,
                status=enrollment.status,
                enrolled_at=enrollment.enrolled_at,
                started_at=enrollment.started_at,
                completed_at=enrollment.completed_at,
                graduated_at=enrollment.graduated_at,
                modules=module_summaries,
                completed_modules=completed_count,
                total_modules=total_modules,
                progress_percent=round(progress_percent, 1),
            )

    # --- Module Detail ---

    def get_module_detail(self, user_id: str, module_id: UUID) -> Optional[ModuleDetailResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            module = data.get_module_by_id(module_id)
            if not module or str(module.course_id) != str(enrollment.course_id):
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            completed_block_ids = (
                [str(bid) for bid in progress.content_blocks_completed] if progress else []
            )

            blocks = []
            for block in sorted(module.content_blocks, key=lambda b: b.order_index):
                blocks.append(
                    ContentBlockResponse(
                        id=block.id,
                        block_type=block.block_type,
                        order_index=block.order_index,
                        title=block.title,
                        content=block.content,
                        is_completed=str(block.id) in completed_block_ids,
                    )
                )

            return ModuleDetailResponse(
                id=module.id,
                title=module.title,
                description=module.description,
                order_index=module.order_index,
                is_required=module.is_required,
                has_milestone_call=module.has_milestone_call,
                has_assessment_quiz=module.has_assessment_quiz,
                milestone_call_config=module.milestone_call_config,
                assessment_quiz_config=module.assessment_quiz_config,
                content_blocks=blocks,
                progress_status=progress.status if progress else "not_started",
                blocks_completed=completed_block_ids,
                milestone_call_passed=progress.milestone_call_passed if progress else None,
                milestone_call_score=progress.milestone_call_score if progress else None,
                milestone_call_attempts=progress.milestone_call_attempts if progress else 0,
                assessment_quiz_passed=progress.assessment_quiz_passed if progress else None,
                assessment_quiz_score=progress.assessment_quiz_score if progress else None,
                assessment_quiz_attempts=progress.assessment_quiz_attempts if progress else 0,
                time_spent_seconds=progress.time_spent_seconds if progress else 0,
            )

    # --- Start Module ---

    def start_module(self, user_id: str, module_id: UUID) -> Optional[ModuleDetailResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            module = data.get_module_by_id(module_id)
            if not module or str(module.course_id) != str(enrollment.course_id):
                return None

            # Update enrollment status to in_progress if first module start
            if enrollment.status == "enrolled":
                enrollment.status = "in_progress"
                enrollment.started_at = datetime.utcnow()

            # Get or create progress
            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            if progress.status == "not_started":
                progress.status = "in_progress"
                progress.started_at = datetime.utcnow()

            db.flush()

        # Return fresh detail from a new session
        return self.get_module_detail(user_id, module_id)

    # --- Block Completion ---

    def complete_block(self, user_id: str, block_id: UUID) -> Optional[BlockCompleteResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            block = data.get_content_block_by_id(block_id)
            if not block:
                return None

            progress = data.get_module_progress(enrollment.id, block.module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, block.module_id)

            # Add block to completed list if not already there
            completed = list(progress.content_blocks_completed or [])
            block_id_str = str(block_id)
            if block_id_str not in [str(bid) for bid in completed]:
                completed.append(block_id_str)
                progress.content_blocks_completed = completed
                db.flush()

            return BlockCompleteResponse(block_id=block_id, is_completed=True)

    # --- Inline Quiz ---

    def submit_inline_quiz(
        self, user_id: str, module_id: UUID, block_id: UUID, answers: list
    ) -> Optional[QuizResultResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            block = data.get_content_block_by_id(block_id)
            if not block or block.block_type != "inline_quiz":
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            # Grade the quiz
            score, correct, total = self._grade_quiz(block.content, answers)
            passed = score >= 70.0

            data.create_quiz_attempt(
                module_progress_id=progress.id,
                quiz_type="inline",
                block_id=block_id,
                answers=[a.model_dump() if hasattr(a, "model_dump") else a for a in answers],
                score=score,
                passed=passed,
            )

            # Mark block as completed if passed
            if passed:
                completed = list(progress.content_blocks_completed or [])
                bid_str = str(block_id)
                if bid_str not in [str(b) for b in completed]:
                    completed.append(bid_str)
                    progress.content_blocks_completed = completed

            db.flush()

            return QuizResultResponse(
                score=score,
                passed=passed,
                total_questions=total,
                correct_answers=correct,
            )

    # --- Assessment Quiz ---

    def submit_assessment_quiz(
        self, user_id: str, module_id: UUID, answers: list
    ) -> Optional[QuizResultResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            module = data.get_module_by_id(module_id)
            if not module or not module.has_assessment_quiz:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            # Grade using assessment_quiz_config
            score, correct, total = self._grade_quiz(module.assessment_quiz_config, answers)
            threshold_decimal = (module.assessment_quiz_config or {}).get("pass_threshold", 0.7)
            passed = score >= (threshold_decimal * 100)

            progress.assessment_quiz_attempts += 1
            progress.assessment_quiz_score = score
            progress.assessment_quiz_passed = passed

            data.create_quiz_attempt(
                module_progress_id=progress.id,
                quiz_type="assessment",
                block_id=None,
                answers=[a.model_dump() if hasattr(a, "model_dump") else a for a in answers],
                score=score,
                passed=passed,
            )

            db.flush()

            return QuizResultResponse(
                score=score,
                passed=passed,
                total_questions=total,
                correct_answers=correct,
            )

    # --- Milestone Call ---

    def start_milestone_call(self, user_id: str, module_id: UUID) -> Optional[CallStartResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            module = data.get_module_by_id(module_id)
            if not module or not module.has_milestone_call:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            # Create call attempt
            attempt = data.create_call_attempt(
                module_progress_id=progress.id,
                call_type="milestone",
                block_id=None,
            )

            # Extract objectives from config
            objectives = []
            if module.milestone_call_config and isinstance(module.milestone_call_config, dict):
                objectives = module.milestone_call_config.get("objectives", [])

            return CallStartResponse(
                call_attempt_id=attempt.id,
                objectives=objectives,
            )

    def complete_milestone_call(
        self,
        user_id: str,
        module_id: UUID,
        score: Optional[float] = None,
        objectives_met: Optional[dict] = None,
        duration_seconds: Optional[int] = None,
    ) -> Optional[CallCompleteResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            module = data.get_module_by_id(module_id)
            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None

            threshold_decimal = (
                (module.milestone_call_config or {}).get("pass_threshold", 0.7) if module else 0.7
            )
            passed = (score or 0) >= (threshold_decimal * 100)
            progress.milestone_call_attempts += 1
            progress.milestone_call_score = score
            progress.milestone_call_passed = passed

            # Update the latest call attempt
            if progress.call_attempts:
                latest = sorted(progress.call_attempts, key=lambda a: a.created_at)[-1]
                latest.score = score
                latest.passed = passed
                latest.objectives_met = objectives_met
                latest.duration_seconds = duration_seconds

            db.flush()

            return CallCompleteResponse(
                passed=passed,
                score=score or 0,
                objectives_met=objectives_met,
                attempts=progress.milestone_call_attempts,
            )

    # --- Inline Call ---

    def start_inline_call(
        self, user_id: str, module_id: UUID, block_id: UUID
    ) -> Optional[CallStartResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            block = data.get_content_block_by_id(block_id)
            if not block or block.block_type != "inline_call":
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            attempt = data.create_call_attempt(
                module_progress_id=progress.id,
                call_type="inline",
                block_id=block_id,
            )

            objectives = []
            if block.content and isinstance(block.content, dict):
                objectives = block.content.get("objectives", [])

            return CallStartResponse(
                call_attempt_id=attempt.id,
                objectives=objectives,
            )

    def complete_inline_call(
        self,
        user_id: str,
        module_id: UUID,
        block_id: UUID,
        score: Optional[float] = None,
        objectives_met: Optional[dict] = None,
        duration_seconds: Optional[int] = None,
    ) -> Optional[CallCompleteResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None

            passed = (score or 0) >= 70.0

            # Update latest inline call attempt for this block
            matching_attempts = [
                a
                for a in progress.call_attempts
                if a.call_type == "inline" and str(a.block_id) == str(block_id)
            ]
            if matching_attempts:
                latest = sorted(matching_attempts, key=lambda a: a.created_at)[-1]
                latest.score = score
                latest.passed = passed
                latest.objectives_met = objectives_met
                latest.duration_seconds = duration_seconds

            # Mark block as completed if passed
            if passed:
                completed = list(progress.content_blocks_completed or [])
                bid_str = str(block_id)
                if bid_str not in [str(b) for b in completed]:
                    completed.append(bid_str)
                    progress.content_blocks_completed = completed

            db.flush()

            attempts_count = len(matching_attempts)
            return CallCompleteResponse(
                passed=passed,
                score=score or 0,
                objectives_met=objectives_met,
                attempts=attempts_count,
            )

    # --- Module Completion ---

    def complete_module(self, user_id: str, module_id: UUID) -> Optional[ModuleCompleteResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            module = data.get_module_by_id(module_id)
            if not module:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None

            # Mark module as completed
            progress.status = "completed"
            progress.completed_at = datetime.utcnow()

            # Check if all modules are completed
            all_modules = data.get_course_modules(enrollment.course_id)
            all_progress = data.get_all_module_progress(enrollment.id)
            completed_ids = {
                str(p.module_id)
                for p in all_progress
                if p.status == "completed" or str(p.module_id) == str(module_id)
            }
            required_ids = {str(m.id) for m in all_modules if m.is_required}
            course_completed = required_ids.issubset(completed_ids)

            if course_completed:
                enrollment.status = "completed"
                enrollment.completed_at = datetime.utcnow()

            # Find next module
            next_module = data.get_next_module(enrollment.course_id, module.order_index)
            is_last = next_module is None

            db.flush()

            return ModuleCompleteResponse(
                module_id=module_id,
                module_title=module.title,
                status="completed",
                next_module_id=next_module.id if next_module else None,
                is_last_module=is_last,
                course_completed=course_completed,
            )

    # --- Progress Overview ---

    def get_progress(self, user_id: str) -> Optional[ProgressOverviewResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            modules = data.get_course_modules(enrollment.course_id)
            all_progress = data.get_all_module_progress(enrollment.id)
            progress_map = {str(p.module_id): p for p in all_progress}

            module_summaries = []
            completed_count = 0
            total_time = 0

            for m in modules:
                p = progress_map.get(str(m.id))
                blocks_total = len(m.content_blocks) if m.content_blocks else 0
                blocks_completed = len(p.content_blocks_completed) if p else 0
                progress_status = p.status if p else "not_started"
                if progress_status == "completed":
                    completed_count += 1
                if p:
                    total_time += p.time_spent_seconds or 0

                module_summaries.append(
                    ModuleSummary(
                        id=m.id,
                        title=m.title,
                        description=m.description,
                        order_index=m.order_index,
                        is_required=m.is_required,
                        has_milestone_call=m.has_milestone_call,
                        has_assessment_quiz=m.has_assessment_quiz,
                        status=m.status,
                        progress_status=progress_status,
                        blocks_completed=blocks_completed,
                        blocks_total=blocks_total,
                    )
                )

            total_modules = len(modules)
            progress_percent = (completed_count / total_modules * 100) if total_modules > 0 else 0

            return ProgressOverviewResponse(
                enrollment_id=enrollment.id,
                course_title=enrollment.course.title if enrollment.course else "",
                status=enrollment.status,
                modules=module_summaries,
                completed_modules=completed_count,
                total_modules=total_modules,
                progress_percent=round(progress_percent, 1),
                total_time_spent_seconds=total_time,
            )

    # --- Graduation ---

    def graduate(self, user_id: str) -> Optional[GraduateResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.get_active_enrollment(user_id)
            if not enrollment:
                return None

            if enrollment.status != "completed":
                return GraduateResponse(
                    success=False,
                    message="Course not yet completed. Complete all required modules first.",
                )

            now = datetime.utcnow()
            enrollment.status = "graduated"
            enrollment.graduated_at = now

            # Flip hatch_required to False on profile
            data.set_hatch_required(user_id, False)

            db.flush()

            return GraduateResponse(
                success=True,
                message="Congratulations! You have graduated from the Hatch program.",
                graduated_at=now,
            )

    # --- Quiz Grading Helper ---

    @staticmethod
    def _grade_quiz(quiz_config: Optional[dict], answers: list) -> tuple[float, int, int]:
        """Grade a quiz from config and answers. Returns (score_percent, correct, total)."""
        if not quiz_config or not isinstance(quiz_config, dict):
            return (100.0, 0, 0)

        # Handle both formats: assessment quiz wraps in "questions" list,
        # inline quiz IS the question directly (has correct_index at top level)
        questions = quiz_config.get("questions", [])
        if not questions and "correct_index" in quiz_config:
            questions = [quiz_config]

        if not questions:
            return (100.0, 0, 0)

        total = len(questions)
        correct = 0

        # Build answer map: question index (as string) -> selected answer index (as string)
        answer_map = {}
        for a in answers:
            if hasattr(a, "question_id"):
                answer_map[str(a.question_id)] = str(a.selected_answer)
            elif isinstance(a, dict):
                answer_map[str(a.get("question_id", ""))] = str(a.get("selected_answer", ""))

        for i, q in enumerate(questions):
            correct_index = q.get("correct_index")
            if correct_index is None:
                continue
            selected = answer_map.get(str(i))
            if selected is not None:
                try:
                    if int(selected) == int(correct_index):
                        correct += 1
                except (ValueError, TypeError):
                    pass

        score = (correct / total * 100) if total > 0 else 0
        return (round(score, 1), correct, total)
