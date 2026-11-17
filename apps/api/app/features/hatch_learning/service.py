"""
Hatch Learning Service - Business logic for the rep learning flow
"""

import logging
from datetime import datetime
from typing import Optional
from uuid import UUID

from app.database import get_db_session
from app.lib.hatch_human_copy import (
    display_hatch_description,
    display_hatch_json,
    display_hatch_title,
)
from app.llm_guardrails.transcript_guard import raw_transcript_error
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempt_items import HatchQuizAttemptItem
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.profiles import Profile

from .call_integration import HatchCallIntegration
from .data import HatchLearningData
from .experience import filter_modules_for_experience, get_profile_experience_level
from .schemas import (
    ArenaProgressSummary,
    BlockCompleteResponse,
    CallCompleteResponse,
    CallStartResponse,
    CoachingNudgeResponse,
    ContentBlockResponse,
    EnrollmentListItemResponse,
    EnrollmentResponse,
    GraduateResponse,
    ModuleCompleteResponse,
    ModuleDetailResponse,
    ModulePracticeCompleteResponse,
    ModuleSummary,
    ProgressOverviewResponse,
    QuizResultResponse,
)
from .scoring import (
    MIN_PASS_PERCENT,
    effective_threshold,
    grade_quiz_payload,
    grade_score,
    in_learner_rotation,
)

logger = logging.getLogger(__name__)

MODULE_ASSESSMENT_PASSING_SCORE = MIN_PASS_PERCENT
MODULE_PRACTICE_PASSING_SCORE = MIN_PASS_PERCENT


class HatchLearningService:
    def _ensure_module_practice_dict(self, progress) -> dict:
        mp = getattr(progress, "module_practice", None)
        if not isinstance(mp, dict):
            mp = {}
        return dict(mp)

    def _recompute_module_score_snapshot(self, mp: dict) -> None:
        components = []
        for key in ("mcq_avg_score", "activity_avg_score", "voice_avg_score"):
            v = mp.get(key)
            if isinstance(v, (int, float)):
                components.append(float(v))
        if components:
            mp["module_score"] = round(sum(components) / len(components), 1)

    def _record_mcq_score(
        self, progress, score: float, block_id: Optional[UUID] = None, score_type: str = "inline"
    ) -> None:
        mp = self._ensure_module_practice_dict(progress)
        mcq_by_block = dict(mp.get("mcq_scores_by_block") or {})
        if block_id is not None:
            key = str(block_id)
        else:
            key = f"{score_type}_{int(mp.get('mcq_attempts', 0)) + 1}"
        mcq_by_block[key] = float(score)
        scores = [float(v) for v in mcq_by_block.values()]
        mp["mcq_scores_by_block"] = mcq_by_block
        if scores:
            mp["mcq_avg_score"] = round(sum(scores) / len(scores), 1)
        mp["mcq_attempts"] = int(mp.get("mcq_attempts", 0)) + 1
        self._recompute_module_score_snapshot(mp)
        progress.module_practice = mp

    def record_in_lesson_quiz_choice(self, progress, *, question: str, correct: bool) -> None:
        """Persist one in-lesson quiz pick so Course Analytics can show a real quiz score."""
        import hashlib

        prompt = (question or "").strip()
        if not prompt:
            return
        key = hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:20]
        mp = self._ensure_module_practice_dict(progress)
        by_prompt = dict(mp.get("quiz_choice_by_prompt") or {})
        by_prompt[key] = 100.0 if correct else 0.0
        scores = [float(v) for v in by_prompt.values() if isinstance(v, (int, float))]
        mp["quiz_choice_by_prompt"] = by_prompt
        if scores:
            avg = round(sum(scores) / len(scores), 1)
            mp["mcq_avg_score"] = avg
            progress.assessment_quiz_score = avg
            progress.assessment_quiz_passed = avg >= MIN_PASS_PERCENT
        self._recompute_module_score_snapshot(mp)
        progress.module_practice = mp

    def record_quiz_session_score(
        self, progress, score: float, block_id: Optional[UUID] = None
    ) -> None:
        """Analytics-only snapshot. Does not set assessment_quiz_passed (client-trusted)."""
        clamped = max(0.0, min(100.0, float(score)))
        # Keep a display score for Course Analytics; pass/fail comes from graded submits.
        progress.assessment_quiz_score = clamped
        mp = self._ensure_module_practice_dict(progress)
        if block_id is not None:
            finished = {str(x) for x in (mp.get("quiz_blocks_finished") or []) if x}
            finished.add(str(block_id))
            mp["quiz_blocks_finished"] = sorted(finished)
            progress.module_practice = mp

    def _record_activity_score(self, progress, score: float, source: str) -> None:
        mp = self._ensure_module_practice_dict(progress)
        by_source = dict(mp.get("activity_scores_by_source") or {})
        scores_for_source = list(by_source.get(source) or [])
        scores_for_source.append(float(score))
        by_source[source] = scores_for_source
        all_scores = [float(v) for arr in by_source.values() for v in arr]
        mp["activity_scores_by_source"] = by_source
        if all_scores:
            mp["activity_avg_score"] = round(sum(all_scores) / len(all_scores), 1)
        self._recompute_module_score_snapshot(mp)
        progress.module_practice = mp

    def _record_voice_score(self, progress, score: float, source: str) -> None:
        mp = self._ensure_module_practice_dict(progress)
        by_source = dict(mp.get("voice_scores_by_source") or {})
        scores_for_source = list(by_source.get(source) or [])
        scores_for_source.append(float(score))
        by_source[source] = scores_for_source
        all_scores = [float(v) for arr in by_source.values() for v in arr]
        mp["voice_scores_by_source"] = by_source
        if all_scores:
            mp["voice_avg_score"] = round(sum(all_scores) / len(all_scores), 1)
        self._recompute_module_score_snapshot(mp)
        progress.module_practice = mp

    def _assessment_config(self, module) -> tuple[bool, int]:
        """Whether this module has a live voice assessment, plus passing score."""
        passing = MODULE_ASSESSMENT_PASSING_SCORE
        found = False
        for block in getattr(module, "content_blocks", None) or []:
            if getattr(block, "block_type", None) != "module_assessment":
                continue
            found = True
            content = getattr(block, "content", None)
            if isinstance(content, dict):
                raw = content.get("passingScore")
                try:
                    if raw is not None:
                        passing = int(raw)
                except (TypeError, ValueError):
                    pass
            break
        return found, max(MODULE_ASSESSMENT_PASSING_SCORE, passing)

    def _practice_meets_minimum(self, progress) -> bool:
        mp = getattr(progress, "module_practice", None)
        if not isinstance(mp, dict):
            return True
        self._recompute_module_score_snapshot(mp)
        score = mp.get("module_score")
        if not isinstance(score, (int, float)):
            return True
        return float(score) >= MODULE_PRACTICE_PASSING_SCORE

    def _extract_module_scores(
        self, progress
    ) -> tuple[Optional[float], Optional[float], Optional[float], Optional[float]]:
        mp = getattr(progress, "module_practice", None) if progress else None
        if not isinstance(mp, dict):
            return (None, None, None, None)
        mcq = mp.get("mcq_avg_score")
        activity = mp.get("activity_avg_score")
        voice = mp.get("voice_avg_score")
        module_score = mp.get("module_score")
        return (
            float(mcq) if isinstance(mcq, (int, float)) else None,
            float(activity) if isinstance(activity, (int, float)) else None,
            float(voice) if isinstance(voice, (int, float)) else None,
            float(module_score) if isinstance(module_score, (int, float)) else None,
        )

    # --- Enrollment ---

    def get_enrollment(
        self,
        user_id: str,
        enrollment_id: Optional[UUID] = None,
        course_id: Optional[UUID] = None,
    ) -> Optional[EnrollmentResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.resolve_enrollment(
                user_id,
                enrollment_id=enrollment_id,
                course_id=course_id,
            )
            if not enrollment:
                return None

            data.refresh_stale_completion(enrollment)

            modules = data.get_course_modules(enrollment.course_id)
            prof = db.query(Profile).filter(Profile.id == UUID(user_id)).first()
            level = get_profile_experience_level(prof.onboarding_data if prof else None)
            modules = filter_modules_for_experience(
                modules,
                level,
                placement_completed=bool(getattr(enrollment, "placement_completed", False)),
            )
            all_progress = data.get_all_module_progress(enrollment.id)
            progress_map = {str(p.module_id): p for p in all_progress}

            module_summaries = []
            completed_count = 0
            for m in modules:
                p = progress_map.get(str(m.id))
                mcq_score, activity_score, voice_score, module_score = self._extract_module_scores(
                    p
                )
                blocks_total = len(m.content_blocks) if m.content_blocks else 0
                blocks_completed = len(p.content_blocks_completed) if p else 0
                progress_status = p.status if p else "not_started"
                if progress_status == "completed" and blocks_total > 0:
                    blocks_completed = blocks_total
                if progress_status == "completed":
                    completed_count += 1

                archetype = getattr(m, "archetype", None)
                arena_progress = None
                if archetype == "arena" or (
                    getattr(m, "block_flow", None)
                    and len(m.block_flow) > 0
                    and m.block_flow[0] == "arena_intro"
                ):
                    if p and getattr(p, "arena_state", None):
                        ast = p.arena_state or {}
                        stage_names = [
                            ("opening", "Your pitch"),
                            ("discovery", "Discovery"),
                            ("objections", "Objection handling"),
                            ("closing", "Closing"),
                            ("full_conversation", "Final conversation"),
                        ]
                        stages_out = []
                        current = ast.get("current_stage", "opening")
                        stage_passed = ast.get("stage_passed") or {}
                        stage_scores = ast.get("stage_scores") or {}
                        for key, title in stage_names:
                            scores = stage_scores.get(key, [])
                            best = (
                                max((s.get("score", 0) for s in scores), default=0) if scores else 0
                            )
                            stages_out.append(
                                {
                                    "stage": key,
                                    "title": title,
                                    "status": (
                                        "passed"
                                        if stage_passed.get(key)
                                        else ("current" if current == key else "locked")
                                    ),
                                    "best_score": best,
                                    "attempts": len(scores),
                                    "passed": stage_passed.get(key, False),
                                }
                            )
                        arena_progress = ArenaProgressSummary(
                            stages=stages_out,
                            total_sessions=ast.get("total_sessions", 0),
                            graduated=ast.get("status") == "graduated",
                            current_stage=ast.get("current_stage"),
                            current_stage_attempt=ast.get("current_stage_attempt"),
                        )
                    else:
                        arena_progress = ArenaProgressSummary()

                module_summaries.append(
                    ModuleSummary(
                        id=m.id,
                        title=display_hatch_title(m.title),
                        description=display_hatch_description(m.description),
                        order_index=m.order_index,
                        is_required=m.is_required,
                        has_milestone_call=m.has_milestone_call,
                        has_assessment_quiz=m.has_assessment_quiz,
                        status=m.status,
                        progress_status=progress_status,
                        blocks_completed=blocks_completed,
                        blocks_total=blocks_total,
                        archetype=archetype,
                        arena_progress=arena_progress,
                        assessment_quiz_score=(
                            float(p.assessment_quiz_score)
                            if p and p.assessment_quiz_score is not None
                            else None
                        ),
                        mcq_score=mcq_score,
                        activity_score=activity_score,
                        voice_score=voice_score,
                        module_score=module_score,
                        last_touched_at=p.updated_at if p else None,
                    )
                )

            total_modules = len(modules)
            progress_percent = (completed_count / total_modules * 100) if total_modules > 0 else 0

            vet_hint = None
            if level.value == "veteran" and not getattr(enrollment, "placement_completed", False):
                vet_hint = (
                    "Based on your experience level, start with the placement assessment. "
                    "Pass it to unlock advanced modules faster."
                )

            return EnrollmentResponse(
                id=enrollment.id,
                course_id=enrollment.course_id,
                course_title=display_hatch_title(
                    enrollment.course.title if enrollment.course else ""
                ),
                course_description=display_hatch_description(
                    enrollment.course.description if enrollment.course else None
                ),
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
                experience_level=level.value,
                veteran_fast_track_hint=vet_hint,
            )

    # --- Module Detail ---

    def _enrollment_for_module(
        self, data: HatchLearningData, user_id: str, module: HatchModule
    ) -> Optional[HatchEnrollment]:
        """Resolve enrollment for module detail / start.

        Auto-enrolls only when the learner has no enrollment row at all.
        Graduated enrollments are not reopened by opening a module — that
        requires an admin assign (or another explicit reactivate path).
        """
        enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
        if enrollment:
            return enrollment
        profile = data.get_profile(user_id)
        if profile and profile.organization_id:
            return data.ensure_enrollment_for_course(
                user_id,
                module.course_id,
                profile.organization_id,
            )
        return None

    def get_module_detail(self, user_id: str, module_id: UUID) -> Optional[ModuleDetailResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = self._enrollment_for_module(data, user_id, module)
            if not enrollment:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            completed_block_ids = (
                [str(bid) for bid in progress.content_blocks_completed] if progress else []
            )

            blocks = []
            module_needs_review = getattr(module, "status", None) == "needs_review"
            for block in sorted(
                module.content_blocks,
                key=lambda b: (
                    b.sort_order if getattr(b, "sort_order", None) is not None else b.order_index
                ),
            ):
                if module_needs_review and (block.block_type or "") in {
                    "quiz",
                    "inline_quiz",
                    "knowledge_check",
                    "checkpoint_mcq",
                    "module_assessment",
                }:
                    continue
                if not in_learner_rotation(getattr(block, "status", None), block.block_type):
                    continue
                content = block.content
                if raw_transcript_error(content):
                    continue
                if block.block_type == "module_assessment" and isinstance(content, dict):
                    from hatch.module_assessment.scope_guard import ensure_trainee_facing_brief

                    brief = content.get("scenarioBrief")
                    fixed = ensure_trainee_facing_brief(
                        str(brief) if brief is not None else None,
                        str(content.get("moduleTitle") or module.title or ""),
                    )
                    if fixed != (str(brief).strip() if brief else ""):
                        content = {**content, "scenarioBrief": fixed}
                content = display_hatch_json(content)
                blocks.append(
                    ContentBlockResponse(
                        id=block.id,
                        block_type=block.block_type,
                        order_index=block.order_index,
                        title=display_hatch_title(block.title) if block.title else block.title,
                        content=content,
                        is_completed=str(block.id) in completed_block_ids,
                    )
                )

            meta = getattr(module, "module_metadata", None) or {}
            if not isinstance(meta, dict):
                meta = {}
            eomp = meta.get("end_of_module_practice")
            if eomp is None:
                eomp = {"enabled": False}
            mp_prog = getattr(progress, "module_practice", None) if progress else None
            if not isinstance(mp_prog, dict):
                mp_prog = {}

            assessment_config = module.assessment_quiz_config
            if module_needs_review and isinstance(assessment_config, dict):
                assessment_config = {**assessment_config, "questions": []}
            return ModuleDetailResponse(
                id=module.id,
                title=display_hatch_title(module.title),
                description=display_hatch_description(module.description),
                order_index=module.order_index,
                is_required=module.is_required,
                has_milestone_call=module.has_milestone_call,
                has_assessment_quiz=bool(module.has_assessment_quiz) and not module_needs_review,
                block_flow=getattr(module, "block_flow", None),
                archetype=getattr(module, "archetype", None),
                milestone_call_config=display_hatch_json(module.milestone_call_config),
                assessment_quiz_config=display_hatch_json(assessment_config),
                content_blocks=blocks,
                progress_status=progress.status if progress else "not_started",
                blocks_completed=completed_block_ids,
                milestone_call_passed=(progress.milestone_call_passed if progress else None),
                milestone_call_score=(progress.milestone_call_score if progress else None),
                milestone_call_attempts=(progress.milestone_call_attempts if progress else 0),
                assessment_quiz_passed=(progress.assessment_quiz_passed if progress else None),
                assessment_quiz_score=(progress.assessment_quiz_score if progress else None),
                assessment_quiz_attempts=(progress.assessment_quiz_attempts if progress else 0),
                time_spent_seconds=progress.time_spent_seconds if progress else 0,
                end_of_module_practice=eomp if isinstance(eomp, dict) else {"enabled": False},
                module_practice_progress=mp_prog,
            )

    # --- Start Module ---

    def start_module(self, user_id: str, module_id: UUID) -> Optional[ModuleDetailResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = self._enrollment_for_module(data, user_id, module)
            if not enrollment:
                return None

            # Sequential unlock: required prior modules must be completed (server-side).
            # Matches frontend isModuleUnlocked so deep links cannot skip ahead.
            course_modules = sorted(
                data.get_course_modules(enrollment.course_id),
                key=lambda m: (m.order_index or 0, str(m.id)),
            )
            try:
                idx = next(i for i, m in enumerate(course_modules) if str(m.id) == str(module_id))
            except StopIteration:
                idx = -1
            if idx > 0:
                all_progress = {
                    str(p.module_id): p for p in data.get_all_module_progress(enrollment.id)
                }
                for prev in course_modules[:idx]:
                    if not getattr(prev, "is_required", True):
                        continue
                    prev_prog = all_progress.get(str(prev.id))
                    prev_status = getattr(prev_prog, "status", None) if prev_prog else None
                    if prev_status != "completed":
                        raise ValueError("previous_module_required")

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
            block = data.get_content_block_by_id(block_id)
            if not block:
                return None
            module = data.get_module_by_id(block.module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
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
            if (block.block_type or "") in {
                "quiz",
                "inline_quiz",
                "knowledge_check",
                "checkpoint_mcq",
            }:
                mp = self._ensure_module_practice_dict(progress)
                finished = {str(x) for x in (mp.get("quiz_blocks_finished") or []) if x}
                finished.add(block_id_str)
                mp["quiz_blocks_finished"] = sorted(finished)
                progress.module_practice = mp
            db.flush()

            return BlockCompleteResponse(block_id=block_id, is_completed=True)

    # --- Inline Quiz ---

    def _quiz_replay(self, db, progress_id, idempotency_key: Optional[str]):
        if not idempotency_key:
            return None
        return (
            db.query(HatchQuizAttempt)
            .filter(
                HatchQuizAttempt.module_progress_id == progress_id,
                HatchQuizAttempt.idempotency_key == idempotency_key,
            )
            .first()
        )

    def _store_quiz_attempt(
        self,
        db,
        data,
        progress,
        module,
        grade,
        answers,
        *,
        quiz_type: str,
        block_id,
        idempotency_key: Optional[str],
    ):
        prior = (
            db.query(HatchQuizAttempt)
            .filter(
                HatchQuizAttempt.module_progress_id == progress.id,
                HatchQuizAttempt.quiz_type == quiz_type,
            )
            .count()
        )
        dumped = [a.model_dump() if hasattr(a, "model_dump") else a for a in answers]
        attempt = data.create_quiz_attempt(
            module_progress_id=progress.id,
            quiz_type=quiz_type,
            block_id=block_id,
            answers=dumped,
            score=grade.score_percent,
            passed=grade.passed,
            attempt_no=prior + 1,
            status="passed" if grade.passed else "failed",
            threshold_snapshot=grade.threshold,
            content_version=int(getattr(module, "version", None) or 1),
            idempotency_key=idempotency_key,
            per_objective=grade.per_objective,
            diagnosis=grade.diagnosis,
        )
        for item in grade.items:
            db.add(
                HatchQuizAttemptItem(
                    attempt_id=attempt.id,
                    objective_key=item.objective_key,
                    variant_id=item.variant_id,
                    answer={"value": item.answer},
                    correct=item.correct,
                    critical=item.critical,
                    confidence=item.confidence,
                    source_version=item.source_version,
                )
            )
        return attempt

    def submit_inline_quiz(
        self,
        user_id: str,
        module_id: UUID,
        block_id: UUID,
        answers: list,
        idempotency_key: Optional[str] = None,
        client_passed: Optional[bool] = None,
    ) -> Optional[QuizResultResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            block = data.get_content_block_by_id(block_id)
            if not block or block.block_type != "inline_quiz":
                return None
            if not in_learner_rotation(getattr(block, "status", None), block.block_type):
                return None
            if raw_transcript_error(block.content):
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            replay = self._quiz_replay(db, progress.id, idempotency_key)
            grade = grade_quiz_payload(block.content, answers, client_passed=client_passed)
            if replay is not None:
                return QuizResultResponse(
                    score=replay.score or 0,
                    passed=bool(replay.passed),
                    total_questions=grade.total,
                    correct_answers=grade.correct,
                )

            score = grade.score_percent
            passed = grade.passed
            correct = grade.correct
            total = grade.total

            self._store_quiz_attempt(
                db,
                data,
                progress,
                module,
                grade,
                answers,
                quiz_type="inline",
                block_id=block_id,
                idempotency_key=idempotency_key,
            )

            # Persist inline quiz/activity scoring on module progress for history surfaces.
            module_practice = self._ensure_module_practice_dict(progress)
            inline_scores_by_block = dict(module_practice.get("inline_quiz_scores_by_block") or {})
            inline_scores_by_block[str(block_id)] = float(score)
            inline_scores = [float(v) for v in inline_scores_by_block.values()]
            inline_avg = (
                round(sum(inline_scores) / len(inline_scores), 1) if inline_scores else float(score)
            )
            module_practice["inline_quiz_scores_by_block"] = inline_scores_by_block
            module_practice["inline_quiz_avg_score"] = inline_avg
            module_practice["activity_score"] = inline_avg
            module_practice["inline_quiz_attempts"] = (
                int(module_practice.get("inline_quiz_attempts", 0)) + 1
            )
            progress.module_practice = module_practice
            self._record_mcq_score(progress, float(score), block_id=block_id, score_type="inline")
            self._record_activity_score(progress, float(score), source="inline_quiz")

            # For modules without a separate assessment quiz, keep quiz fields populated from inline activity.
            if not module.has_assessment_quiz:
                progress.assessment_quiz_attempts += 1
                progress.assessment_quiz_score = inline_avg
                progress.assessment_quiz_passed = inline_avg >= MIN_PASS_PERCENT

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
        self,
        user_id: str,
        module_id: UUID,
        answers: list,
        idempotency_key: Optional[str] = None,
        client_passed: Optional[bool] = None,
    ) -> Optional[QuizResultResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module or not module.has_assessment_quiz:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            if getattr(module, "status", None) == "needs_review":
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            replay = self._quiz_replay(db, progress.id, idempotency_key)
            stored = (module.assessment_quiz_config or {}).get("pass_threshold", MIN_PASS_PERCENT)
            grade = grade_quiz_payload(
                module.assessment_quiz_config,
                answers,
                threshold=stored,
                client_passed=client_passed,
            )
            if replay is not None:
                return QuizResultResponse(
                    score=replay.score or 0,
                    passed=bool(replay.passed),
                    total_questions=grade.total,
                    correct_answers=grade.correct,
                )

            score = grade.score_percent
            passed = grade.passed
            correct = grade.correct
            total = grade.total

            progress.assessment_quiz_attempts += 1
            progress.assessment_quiz_score = score
            progress.assessment_quiz_passed = passed
            self._record_mcq_score(progress, float(score), block_id=None, score_type="assessment")

            self._store_quiz_attempt(
                db,
                data,
                progress,
                module,
                grade,
                answers,
                quiz_type="assessment",
                block_id=None,
                idempotency_key=idempotency_key,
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
            module = data.get_module_by_id(module_id)
            if not module or not module.has_milestone_call:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            # Get user's organization for persona enrichment
            profile = data.get_profile(user_id)
            organization_id = profile.organization_id if profile else None

            # Extract call config
            call_config = module.milestone_call_config or {}
            objectives = call_config.get("objectives", []) if isinstance(call_config, dict) else []

            # Create training session with enriched persona
            session_data = None
            if organization_id:
                call_integration = HatchCallIntegration()
                session_data = call_integration.create_hatch_training_session(
                    user_id=user_id,
                    organization_id=organization_id,
                    call_config=call_config,
                    call_type="milestone",
                    module_id=module_id,
                    block_id=None,
                )

            # Create call attempt with training session reference
            attempt = data.create_call_attempt(
                module_progress_id=progress.id,
                call_type="milestone",
                block_id=None,
                training_session_id=(UUID(session_data["session_id"]) if session_data else None),
            )

            return CallStartResponse(
                call_attempt_id=attempt.id,
                training_session_id=(UUID(session_data["session_id"]) if session_data else None),
                persona_name=session_data["persona_name"] if session_data else None,
                objectives=objectives,
            )

    def start_module_practice(self, user_id: str, module_id: UUID) -> Optional[CallStartResponse]:
        """Start voice practice for end-of-module gate (Apply what you learned)."""
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            meta = getattr(module, "module_metadata", None) or {}
            if not isinstance(meta, dict):
                meta = {}
            eomp = meta.get("end_of_module_practice") or {}
            if not isinstance(eomp, dict) or not eomp.get("enabled"):
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            profile = data.get_profile(user_id)
            organization_id = profile.organization_id if profile else None

            focus = eomp.get("focus_skills") or eomp.get("objectives")
            if isinstance(focus, str):
                objectives = [focus]
            elif isinstance(focus, list):
                objectives = [str(x) for x in focus if x]
            else:
                objectives = [f"Apply what you learned in {module.title}"]

            scenario = (
                eomp.get("scenario_description")
                or eomp.get("scenario")
                or (
                    f"Role-play applying key ideas from «{module.title}» with realistic "
                    "pushback and objections."
                )
            )

            persona_cfg = eomp.get("persona_config")
            if not isinstance(persona_cfg, dict):
                persona_cfg = {}

            call_config = {
                "objectives": objectives,
                "scenario": scenario,
                "persona_config": persona_cfg,
            }

            session_data = None
            if organization_id:
                call_integration = HatchCallIntegration()
                session_data = call_integration.create_hatch_training_session(
                    user_id=user_id,
                    organization_id=organization_id,
                    call_config=call_config,
                    call_type="module_practice",
                    module_id=module_id,
                    block_id=None,
                )

            attempt = data.create_call_attempt(
                module_progress_id=progress.id,
                call_type="module_practice",
                block_id=None,
                training_session_id=(UUID(session_data["session_id"]) if session_data else None),
            )

            return CallStartResponse(
                call_attempt_id=attempt.id,
                training_session_id=(UUID(session_data["session_id"]) if session_data else None),
                persona_name=session_data["persona_name"] if session_data else None,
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
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None

            # Prefer server-scored training session; ignore client score when linked.
            final_score = None
            final_objectives_met = objectives_met
            final_duration = duration_seconds
            score_trusted = False
            latest = None
            if progress.call_attempts:
                latest = sorted(progress.call_attempts, key=lambda a: a.created_at)[-1]
                if latest.training_session_id:
                    call_integration = HatchCallIntegration()
                    session_result = call_integration.get_session_result(latest.training_session_id)
                    final_score = session_result.score
                    if session_result.objectives_met is not None:
                        final_objectives_met = session_result.objectives_met
                    if session_result.duration_seconds is not None:
                        final_duration = session_result.duration_seconds
                    score_trusted = True
                elif score is not None:
                    # Legacy path with no linked session: display only, do not pass.
                    final_score = score

            threshold = effective_threshold(
                (module.milestone_call_config or {}).get("pass_threshold") if module else None
            )
            graded = grade_score(final_score or 0, threshold=threshold)
            passed = bool(score_trusted and graded.passed)
            progress.milestone_call_attempts += 1
            progress.milestone_call_score = final_score
            progress.milestone_call_passed = passed
            if score_trusted and final_score is not None:
                self._record_voice_score(progress, float(final_score), source="milestone_call")

            if latest is not None:
                latest.score = final_score
                latest.passed = passed
                latest.objectives_met = final_objectives_met
                latest.duration_seconds = final_duration
                latest.attempt_no = progress.milestone_call_attempts
                latest.status = "passed" if passed else "failed"
                latest.threshold_snapshot = threshold
                latest.content_version = int(getattr(module, "version", None) or 1)
                latest.diagnosis = graded.diagnosis

            db.flush()

            return CallCompleteResponse(
                passed=passed,
                score=final_score or 0,
                objectives_met=final_objectives_met,
                attempts=progress.milestone_call_attempts,
            )

    # --- Inline Call ---

    def start_inline_call(
        self, user_id: str, module_id: UUID, block_id: UUID
    ) -> Optional[CallStartResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            block = data.get_content_block_by_id(block_id)
            if not block or block.block_type not in ("inline_call", "interactive_call"):
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)

            # Get user's organization for persona enrichment
            profile = data.get_profile(user_id)
            organization_id = profile.organization_id if profile else None

            # Extract call config from block content
            call_config = block.content if isinstance(block.content, dict) else {}
            objectives = (
                call_config.get("objectives")
                or call_config.get("coachingHints")
                or call_config.get("coaching_hints")
                or []
            )

            # Create training session with enriched persona
            session_data = None
            if organization_id:
                call_integration = HatchCallIntegration()
                session_data = call_integration.create_hatch_training_session(
                    user_id=user_id,
                    organization_id=organization_id,
                    call_config=call_config,
                    call_type="inline",
                    module_id=module_id,
                    block_id=block_id,
                )

            # Create call attempt with training session reference
            attempt = data.create_call_attempt(
                module_progress_id=progress.id,
                call_type="inline",
                block_id=block_id,
                training_session_id=(UUID(session_data["session_id"]) if session_data else None),
            )

            return CallStartResponse(
                call_attempt_id=attempt.id,
                training_session_id=(UUID(session_data["session_id"]) if session_data else None),
                persona_name=session_data["persona_name"] if session_data else None,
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
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None

            final_score = None
            final_objectives_met = objectives_met
            final_duration = duration_seconds
            score_trusted = False

            matching_attempts = [
                a
                for a in progress.call_attempts
                if a.call_type == "inline" and str(a.block_id) == str(block_id)
            ]

            latest = None
            if matching_attempts:
                latest = sorted(matching_attempts, key=lambda a: a.created_at)[-1]
                if latest.training_session_id:
                    call_integration = HatchCallIntegration()
                    session_result = call_integration.get_session_result(latest.training_session_id)
                    final_score = session_result.score
                    if session_result.objectives_met is not None:
                        final_objectives_met = session_result.objectives_met
                    if session_result.duration_seconds is not None:
                        final_duration = session_result.duration_seconds
                    score_trusted = True
                elif score is not None:
                    final_score = score

            graded = grade_score(final_score or 0)
            passed = bool(score_trusted and graded.passed)

            if latest is not None:
                latest.score = final_score
                latest.passed = passed
                latest.objectives_met = final_objectives_met
                latest.duration_seconds = final_duration
                latest.status = "passed" if passed else "failed"
                latest.threshold_snapshot = graded.threshold
                latest.content_version = int(getattr(module, "version", None) or 1)
                latest.diagnosis = graded.diagnosis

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
                score=final_score or 0,
                objectives_met=final_objectives_met,
                attempts=attempts_count,
            )

    # --- Module Completion ---

    def complete_module_practice(
        self, user_id: str, module_id: UUID, score: float, passed: bool = False
    ) -> Optional[ModulePracticeCompleteResponse]:
        del passed  # client pass/fail is ignored
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None
            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None
            # Prefer linked training-session score over client-supplied score.
            trusted_score: Optional[float] = None
            practice_attempts = [
                a for a in (progress.call_attempts or []) if a.call_type == "module_practice"
            ]
            if practice_attempts:
                latest = sorted(practice_attempts, key=lambda a: a.created_at)[-1]
                if latest.training_session_id:
                    session_result = HatchCallIntegration().get_session_result(
                        latest.training_session_id
                    )
                    if session_result.score is not None:
                        trusted_score = float(session_result.score)
            effective_score = trusted_score if trusted_score is not None else float(score)
            mp = self._ensure_module_practice_dict(progress)
            attempts = int(mp.get("attempts") or 0) + 1
            graded = grade_score(effective_score)
            # Only mark passed when score came from a linked training session.
            practice_passed = bool(trusted_score is not None and graded.passed)
            mp["attempts"] = attempts
            mp["last_score"] = effective_score
            mp["passed"] = practice_passed
            progress.module_practice = mp
            if trusted_score is not None:
                self._record_voice_score(progress, effective_score, source="end_module_voice")
            db.flush()
            return ModulePracticeCompleteResponse(
                passed=practice_passed, attempts=attempts, last_score=effective_score
            )

    def _module_assessment_best_score(self, db, user_id: str, module_id: UUID) -> Optional[int]:
        """
        Best overall score for a completed hatch_module_assessment call.

        Scores are often written to session_report_cards (feedback pipeline) while
        session_scores stays empty — check both so unlock isn't blocked.
        """
        from sqlalchemy import text
        from sqlalchemy.orm import joinedload

        from app.models.session_report_cards import SessionReportCard
        from app.models.training_sessions import TrainingSession

        mid = str(module_id)
        sessions = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.user_id == user_id)
            .filter(TrainingSession.status == "completed")
            .filter(text("(training_sessions.metadata->>'mode') = 'hatch_module_assessment'"))
            .filter(text("(training_sessions.metadata->>'module_id') = :mid").bindparams(mid=mid))
            .all()
        )
        if not sessions:
            return None

        best: Optional[int] = None
        session_ids = [s.id for s in sessions]
        for s in sessions:
            row_score = getattr(s.scores, "overall_score", None) if s.scores else None
            if row_score is None:
                continue
            try:
                val = int(round(float(row_score)))
            except (TypeError, ValueError):
                continue
            if best is None or val > best:
                best = val

        cards = (
            db.query(SessionReportCard.overall_score)
            .filter(SessionReportCard.session_id.in_(session_ids))
            .all()
        )
        for (card_score,) in cards:
            if card_score is None:
                continue
            try:
                val = int(round(float(card_score)))
            except (TypeError, ValueError):
                continue
            if best is None or val > best:
                best = val
        return best

    def _module_assessment_attempted(self, db, user_id: str, module_id: UUID) -> bool:
        """True when the learner finished at least one module voice assessment call."""
        from sqlalchemy import text

        from app.models.training_sessions import TrainingSession

        mid = str(module_id)
        row = (
            db.query(TrainingSession.id)
            .filter(TrainingSession.user_id == user_id)
            .filter(TrainingSession.status == "completed")
            .filter(text("(training_sessions.metadata->>'mode') = 'hatch_module_assessment'"))
            .filter(text("(training_sessions.metadata->>'module_id') = :mid").bindparams(mid=mid))
            .first()
        )
        return row is not None

    def _module_assessment_passed(
        self, db, user_id: str, module_id: UUID, passing: int = MIN_PASS_PERCENT
    ) -> bool:
        best = self._module_assessment_best_score(db, user_id, module_id)
        return best is not None and best >= passing

    def complete_module(self, user_id: str, module_id: UUID) -> Optional[ModuleCompleteResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            if not module:
                return None
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if not enrollment:
                return None

            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                return None

            meta = getattr(module, "module_metadata", None) or {}
            if not isinstance(meta, dict):
                meta = {}
            has_assessment, passing = self._assessment_config(module)
            if meta.get("company_dna_module") is True:
                has_assessment = True
            if has_assessment:
                best = self._module_assessment_best_score(db, user_id, module_id)
                if best is not None:
                    self._record_voice_score(progress, float(best), source="module_assessment")
                attempted = self._module_assessment_attempted(db, user_id, module_id)
                passed = self._module_assessment_passed(db, user_id, module_id, passing)
                if not attempted:
                    raise ValueError("module_assessment_required")
                if best is None:
                    raise ValueError("module_assessment_scoring")
                if not passed:
                    raise ValueError("module_assessment_failed")

            if not self._practice_meets_minimum(progress):
                raise ValueError("module_score_failed")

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

            try:
                from hatch.notifications.rep_inbox import notify_rep_module_completed

                from app.models.profiles import Profile

                rep = db.query(Profile).filter(Profile.id == user_id).first()
                if rep:
                    notify_rep_module_completed(
                        db,
                        rep_profile=rep,
                        module_title=module.title or "Module",
                        module_id=str(module_id),
                        next_module_title=(next_module.title if next_module else None),
                        next_module_id=(str(next_module.id) if next_module else None),
                    )
                    from hatch.notifications.rep_inbox import maybe_notify_leaderboard_rank_change

                    maybe_notify_leaderboard_rank_change(db, rep_profile=rep)
            except Exception as e:
                logger.warning("Rep module completion notification failed: %s", e)

            try:
                from hatch.notifications.admin_module_complete import (
                    notify_admins_module_completed,
                    performance_from_assessment,
                )

                from app.features.company_dna.company_overview_module import (
                    is_company_overview_module,
                )
                from app.models.profiles import Profile

                if is_company_overview_module(module.title or ""):
                    rep = db.query(Profile).filter(Profile.id == user_id).first()
                    if rep and rep.organization_id:
                        best = None
                        from sqlalchemy import text
                        from sqlalchemy.orm import joinedload

                        from app.models.training_sessions import TrainingSession

                        mid = str(module_id)
                        sessions = (
                            db.query(TrainingSession)
                            .options(joinedload(TrainingSession.scores))
                            .filter(TrainingSession.user_id == user_id)
                            .filter(
                                text(
                                    "(training_sessions.metadata->>'mode') = 'hatch_module_assessment'"
                                )
                            )
                            .filter(
                                text(
                                    "(training_sessions.metadata->>'module_id') = :mid"
                                ).bindparams(mid=mid)
                            )
                            .all()
                        )
                        for s in sessions:
                            sc = getattr(s.scores, "overall_score", None) if s.scores else None
                            if sc is not None:
                                try:
                                    val = int(round(float(sc)))
                                    if best is None or val > best:
                                        best = val
                                except (TypeError, ValueError):
                                    pass
                        perf = performance_from_assessment(
                            best_score=best,
                            passing_score=passing,
                            mentor_summary=(
                                "Certification call completed. See Hatch monitoring for transcript."
                            ),
                            rubric=[
                                "Communication clarity",
                                "Professionalism",
                                "Confidence",
                                "Brand understanding",
                                "Flow",
                            ],
                        )
                        notify_admins_module_completed(
                            db,
                            organization_id=rep.organization_id,
                            rep_profile=rep,
                            module_title=module.title or "Company Information",
                            module_id=str(module_id),
                            performance=perf,
                        )
            except Exception as e:
                logger.warning("Admin module completion notification failed: %s", e)

            _, _, _, module_score = self._extract_module_scores(progress)
            difficulty = None
            if isinstance(meta, dict):
                difficulty = meta.get("difficulty") or meta.get("level")
            if not difficulty:
                content_diff = None
                for block in getattr(module, "content_blocks", None) or []:
                    if getattr(block, "block_type", None) != "module_assessment":
                        continue
                    content = getattr(block, "content", None)
                    if isinstance(content, dict):
                        content_diff = content.get("difficulty") or content.get("level")
                    if content_diff:
                        break
                difficulty = content_diff

            xp_awarded = 0
            xp_total = None
            achievements_unlocked: list[str] = []
            try:
                from app.features.gamification.engine import GamificationEngine

                xp_result = GamificationEngine().award_hatch_module_xp(
                    str(user_id),
                    str(module_id),
                    difficulty=str(difficulty) if difficulty else None,
                    module_score=module_score,
                    course_id=str(module.course_id) if getattr(module, "course_id", None) else None,
                )
                xp_awarded = int(xp_result.get("xp_awarded") or 0)
                if xp_result.get("xp_total") is not None:
                    xp_total = int(xp_result["xp_total"])
                unlocked = xp_result.get("achievements_unlocked") or []
                if isinstance(unlocked, list):
                    achievements_unlocked = [str(c) for c in unlocked]
            except Exception as e:
                logger.warning("Hatch module XP award failed module=%s: %s", module_id, e)

            return ModuleCompleteResponse(
                module_id=module_id,
                module_title=module.title,
                status="completed",
                next_module_id=next_module.id if next_module else None,
                is_last_module=is_last,
                course_completed=course_completed,
                xp_awarded=xp_awarded,
                xp_total=xp_total,
                achievements_unlocked=achievements_unlocked,
            )

    # --- Progress Overview ---

    def list_enrollments(
        self, user_id: str, *, view: str = "outline"
    ) -> list[EnrollmentListItemResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            rows = data.list_user_enrollments(user_id)
            if not rows:
                return []

            course_ids = list({e.course_id for e in rows})
            modules_by_course = data.get_modules_by_course_ids(course_ids)
            enrollment_ids = [e.id for e in rows]
            progress_by_enrollment = data.get_module_progress_by_enrollment_ids(enrollment_ids)
            summary_view = view.strip().lower() == "summary"

            out: list[EnrollmentListItemResponse] = []
            for e in rows:
                mods = modules_by_course.get(e.course_id, [])
                all_progress = progress_by_enrollment.get(e.id, [])
                data.refresh_stale_completion(e, modules=mods, progress_rows=all_progress)
                total_modules = len(mods)
                first_module_id = mods[0].id if mods else None
                mod_ids = {str(m.id) for m in mods}
                completed_count = sum(
                    1
                    for p in all_progress
                    if (p.status or "").lower() == "completed" and str(p.module_id) in mod_ids
                )
                progress_percent = (
                    (completed_count / total_modules * 100) if total_modules > 0 else 0.0
                )

                if summary_view:
                    out.append(
                        EnrollmentListItemResponse(
                            enrollment_id=e.id,
                            course_id=e.course_id,
                            course_title=display_hatch_title(
                                (e.course.title if e.course else "") or "Course"
                            ),
                            status=e.status,
                            updated_at=e.updated_at,
                            completed_at=e.completed_at,
                            module_count=total_modules,
                            modules=[],
                            first_module_id=first_module_id,
                            completed_modules=completed_count,
                            progress_percent=round(progress_percent, 1),
                        )
                    )
                    continue

                outline = [
                    {
                        "id": m.id,
                        "title": display_hatch_title(m.title or "Module")[:255],
                    }
                    for m in mods
                ]
                out.append(
                    EnrollmentListItemResponse(
                        enrollment_id=e.id,
                        course_id=e.course_id,
                        course_title=display_hatch_title(
                            (e.course.title if e.course else "") or "Course"
                        ),
                        status=e.status,
                        updated_at=e.updated_at,
                        completed_at=e.completed_at,
                        module_count=total_modules,
                        modules=outline,
                        first_module_id=first_module_id,
                        completed_modules=completed_count,
                        progress_percent=round(progress_percent, 1),
                    )
                )
            return out

    def get_progress(
        self,
        user_id: str,
        enrollment_id: Optional[UUID] = None,
        course_id: Optional[UUID] = None,
        *,
        allow_ambiguous_primary: bool = False,
    ) -> Optional[ProgressOverviewResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.resolve_enrollment(
                user_id,
                enrollment_id=enrollment_id,
                course_id=course_id,
                allow_ambiguous_primary=allow_ambiguous_primary,
            )
            if not enrollment:
                return None

            data.refresh_stale_completion(enrollment)

            modules = data.get_course_modules(enrollment.course_id)
            all_progress = data.get_all_module_progress(enrollment.id)
            progress_map = {str(p.module_id): p for p in all_progress}

            module_summaries = []
            completed_count = 0
            total_time = 0

            for m in modules:
                p = progress_map.get(str(m.id))
                mcq_score, activity_score, voice_score, module_score = self._extract_module_scores(
                    p
                )
                blocks_total = len(m.content_blocks) if m.content_blocks else 0
                blocks_completed = len(p.content_blocks_completed) if p else 0
                progress_status = p.status if p else "not_started"
                # Finished module: keep block counts consistent with status (UI 100%).
                if progress_status == "completed" and blocks_total > 0:
                    blocks_completed = blocks_total
                if progress_status == "completed":
                    completed_count += 1
                if p:
                    total_time += p.time_spent_seconds or 0

                module_summaries.append(
                    ModuleSummary(
                        id=m.id,
                        title=display_hatch_title(m.title),
                        description=display_hatch_description(m.description),
                        order_index=m.order_index,
                        is_required=m.is_required,
                        has_milestone_call=m.has_milestone_call,
                        has_assessment_quiz=m.has_assessment_quiz,
                        status=m.status,
                        progress_status=progress_status,
                        blocks_completed=blocks_completed,
                        blocks_total=blocks_total,
                        assessment_quiz_score=(
                            float(p.assessment_quiz_score)
                            if p and p.assessment_quiz_score is not None
                            else None
                        ),
                        mcq_score=mcq_score,
                        activity_score=activity_score,
                        voice_score=voice_score,
                        module_score=module_score,
                        last_touched_at=p.updated_at if p else None,
                    )
                )

            total_modules = len(modules)
            progress_percent = (completed_count / total_modules * 100) if total_modules > 0 else 0

            course = enrollment.course
            return ProgressOverviewResponse(
                enrollment_id=enrollment.id,
                course_id=enrollment.course_id,
                course_title=display_hatch_title(course.title if course else ""),
                course_description=display_hatch_description(
                    course.description if course else None
                ),
                status=enrollment.status,
                completed_at=enrollment.completed_at,
                modules=module_summaries,
                completed_modules=completed_count,
                total_modules=total_modules,
                progress_percent=round(progress_percent, 1),
                total_time_spent_seconds=total_time,
            )

    def get_progress_course_map(
        self,
        user_id: str,
        enrollment_id: Optional[UUID] = None,
        course_id: Optional[UUID] = None,
    ):
        from app.features.hatch_learning.schemas import (
            CourseMapModuleSummary,
            CourseMapProgressResponse,
        )

        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.resolve_enrollment(
                user_id,
                enrollment_id=enrollment_id,
                course_id=course_id,
            )
            if not enrollment:
                return None

            data.refresh_stale_completion(enrollment)

            modules = data.get_course_modules(enrollment.course_id)
            all_progress = data.get_all_module_progress(enrollment.id)
            progress_map = {str(p.module_id): p for p in all_progress}

            slim_modules = []
            completed_count = 0
            for m in modules:
                p = progress_map.get(str(m.id))
                progress_status = p.status if p else "not_started"
                if progress_status == "completed":
                    completed_count += 1
                blocks_total = len(m.content_blocks) if m.content_blocks else 0
                blocks_completed = len(p.content_blocks_completed) if p else 0
                if progress_status == "completed" and blocks_total > 0:
                    blocks_completed = blocks_total
                slim_modules.append(
                    CourseMapModuleSummary(
                        id=m.id,
                        title=display_hatch_title(m.title or "Module"),
                        order_index=m.order_index,
                        progress_status=progress_status,
                        blocks_completed=blocks_completed,
                        blocks_total=blocks_total,
                    )
                )

            total_modules = len(modules)
            progress_percent = (completed_count / total_modules * 100) if total_modules > 0 else 0
            course = enrollment.course
            return CourseMapProgressResponse(
                enrollment_id=enrollment.id,
                course_id=enrollment.course_id,
                course_title=display_hatch_title(course.title if course else ""),
                status=enrollment.status,
                completed_at=enrollment.completed_at,
                modules=slim_modules,
                completed_modules=completed_count,
                total_modules=total_modules,
                progress_percent=round(progress_percent, 1),
            )

    def get_coaching_nudge(self, user_id: str) -> Optional[CoachingNudgeResponse]:
        """Rule-based coaching prompt for the Hatch Overview (no LLM).

        Uses the same assigned-course enrollment as the Hatch leaderboard so nudge
        copy/links and cohort rankings never target different courses. Action links
        include ``course_id`` so navigation stays scoped.
        """
        from app.features.hatch_leaderboard.service import (
            build_hatch_leaderboard,
            resolve_viewer_dashboard_enrollment,
        )

        with get_db_session() as db:
            data = HatchLearningData(db)
            dash_enr = resolve_viewer_dashboard_enrollment(db, data, user_id)

        if dash_enr:
            overview = self.get_progress(user_id, enrollment_id=dash_enr.id)
        else:
            # No assigned enrollment — still nudge on primary active (no leaderboard).
            overview = self.get_progress(user_id, allow_ambiguous_primary=True)
        if not overview:
            return None

        course_q = f"?course_id={overview.course_id}"
        first_mod = overview.modules[0] if overview.modules else None
        first_href = (
            f"/hatch/learn/modules/{first_mod.id}{course_q}"
            if first_mod
            else f"/hatch/learn/training{course_q}"
        )
        training_href = f"/hatch/learn/training{course_q}"

        total_mods = max(1, overview.total_modules or 1)
        completed = overview.completed_modules

        if completed >= total_mods:
            return CoachingNudgeResponse(
                message="You've finished the course — head to the Arena to sharpen your skills",
                action_label="Go to My training",
                action_href=training_href,
            )

        if completed == 0:
            return CoachingNudgeResponse(
                message="Your course is ready — start Module 1 to earn your first 100 XP",
                action_label="Start Module 1",
                action_href=first_href,
            )

        lb = build_hatch_leaderboard(user_id)
        if not lb:
            return CoachingNudgeResponse(
                message="Keep going — every module you finish adds Hatch XP.",
                action_label="My training",
                action_href=training_href,
            )

        rows, _ = lb
        me = next((r for r in rows if r.user_id == str(user_id)), None)
        if not me:
            return CoachingNudgeResponse(
                message="Keep going — every module you finish adds Hatch XP.",
                action_label="My training",
                action_href=training_href,
            )

        others = [r for r in rows if r.user_id != str(user_id)]
        cohort_avg = sum(r.modules_completed for r in others) / len(others) if others else 0.0

        if others and me.modules_completed < cohort_avg:
            return CoachingNudgeResponse(
                message="Your teammates are ahead — complete one module today to close the gap",
                action_label="My training",
                action_href=training_href,
            )

        if me.quiz_avg_score > 0 and me.quiz_avg_score < 70:
            weakest_title = "your weakest quiz module"
            weak_href = training_href
            for m in overview.modules:
                if m.assessment_quiz_score is not None and m.assessment_quiz_score < 70:
                    weakest_title = m.title
                    weak_href = f"/hatch/learn/modules/{m.id}{course_q}"
                    break
            return CoachingNudgeResponse(
                message=f"Your quiz average is below 70% — revisit {weakest_title} before moving on",
                action_label="Open module",
                action_href=weak_href,
            )

        if me.streak == 0:
            return CoachingNudgeResponse(
                message="You haven't practiced in a while — even 10 minutes today keeps your streak alive",
                action_label="Continue learning",
                action_href=training_href,
            )

        return CoachingNudgeResponse(
            message="Nice momentum — finish the next module to stack more Hatch XP.",
            action_label="Continue",
            action_href=training_href,
        )

    # --- Graduation ---

    def graduate(
        self,
        user_id: str,
        enrollment_id: Optional[UUID] = None,
        course_id: Optional[UUID] = None,
    ) -> Optional[GraduateResponse]:
        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.resolve_enrollment(
                user_id, enrollment_id=enrollment_id, course_id=course_id
            )
            if not enrollment:
                return None

            # Always require current required-module progress — never trust stale completed_at.
            if not data.required_modules_completed(enrollment):
                # Clear stale pre-graduation completion only. Graduated rows stay
                # graduated — reopening them requires admin assign / reactivate.
                data.refresh_stale_completion(enrollment)
                return GraduateResponse(
                    success=False,
                    message="Course not yet completed. Complete all required modules first.",
                )

            if enrollment.status != "completed":
                enrollment.status = "completed"
                if enrollment.completed_at is None:
                    enrollment.completed_at = datetime.utcnow()
                db.flush()

            now = datetime.utcnow()
            enrollment.status = "graduated"
            enrollment.graduated_at = now

            # Only clear hatch_required when the learner has no other active courses.
            remaining = [
                e
                for e in data.list_user_enrollments(user_id)
                if e.id != enrollment.id and e.status in ("enrolled", "in_progress", "completed")
            ]
            if not remaining:
                data.set_hatch_required(user_id, False)

            db.flush()

            return GraduateResponse(
                success=True,
                message="Congratulations! You have graduated from the Hatch program.",
                graduated_at=now,
            )

    # --- Dev Reset ---

    def reset_hatch_progress(self, user_id: str) -> bool:
        """DEV ONLY: Reset all Hatch progress for testing."""
        with get_db_session() as db:
            # Find ANY enrollment (including graduated) for reset purposes
            enrollment = (
                db.query(HatchEnrollment).filter(HatchEnrollment.user_id == user_id).first()
            )
            if not enrollment:
                return False

            data = HatchLearningData(db)

            # Delete all call attempts for this enrollment's progress records
            all_progress = data.get_all_module_progress(enrollment.id)
            progress_ids = [p.id for p in all_progress]

            if progress_ids:
                db.query(HatchCallAttempt).filter(
                    HatchCallAttempt.module_progress_id.in_(progress_ids)
                ).delete(synchronize_session=False)

                db.query(HatchQuizAttempt).filter(
                    HatchQuizAttempt.module_progress_id.in_(progress_ids)
                ).delete(synchronize_session=False)

            # Delete all module progress records
            db.query(HatchModuleProgress).filter(
                HatchModuleProgress.enrollment_id == enrollment.id
            ).delete(synchronize_session=False)

            # Reset enrollment status
            enrollment.status = "enrolled"
            enrollment.started_at = None
            enrollment.completed_at = None
            enrollment.graduated_at = None

            # Reset hatch_required on profile
            data.set_hatch_required(user_id, True)

            db.flush()
            logger.info(f"Reset Hatch progress for user {user_id}")
            return True

    @staticmethod
    def _grade_quiz(quiz_config: Optional[dict], answers: list) -> tuple[float, int, int]:
        """Grade a quiz from config and answers. Returns (score_percent, correct, total)."""
        if not quiz_config or not isinstance(quiz_config, dict):
            return (100.0, 0, 0)

        # Handle both formats: assessment quiz wraps in "questions" list,
        # inline quiz IS the question directly (has correct_index at top level)
        questions = quiz_config.get("questions", [])
        if not questions and (
            "correct_index" in quiz_config
            or "correctIndex" in quiz_config
            or "correct_answer" in quiz_config
        ):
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
            correct_index = q.get("correct_answer", q.get("correctIndex", q.get("correct_index")))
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
