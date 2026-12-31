"""
Hatch Learning Routes - Rep-facing endpoints for the Hatch learning flow
"""

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.orm import joinedload
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.database import get_db_session
from app.features.auth.context import AuthContext, get_auth_context
from app.features.auth.dependencies import get_current_user
from app.features.auth.routes import get_token
from app.features.hatch_ai.llm import openai_chat_json
from app.features.hatch_courses.ai_content_generator import MODULE_PURPOSES
from app.features.hatch_courses.context_builder import build_company_context
from app.features.hatch_learning.scoring import MIN_PASS_PERCENT
from app.features.training.dto import TrainingSessionCreate
from app.features.training.engine import TrainingEngine
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.session_transcripts import SessionTranscript
from app.models.training_sessions import TrainingSession
from app.voice.persona.prospect_role import DEFAULT_PROSPECT_ROLE, sanitize_prospect_role

from .arena_engine import ArenaOrchestrator, ArenaState, StageScore, merge_arena_state_dict
from .capstone import DEFAULT_CAPSTONE_PASS_SCORE, build_curriculum_digest_from_modules
from .data import AmbiguousEnrollmentError, HatchLearningData
from .module_assessment_mentor import (
    format_voice_transcript,
    resolve_session_overall_score,
    run_module_assessment_mentor_turn,
)
from .read_block_flatten import flatten_read_block_content
from .read_block_tutor import build_module_content_digest, run_read_block_tutor_turn
from .sandbox_spoken_script import beats_to_spoken_script, generate_sandbox_spoken_script
from .schemas import (
    ArenaCallCompleteRequest,
    ArenaCallCompleteResponse,
    ArenaMentorChatRequest,
    ArenaMentorChatResponse,
    ArenaMentorCompleteRequest,
    ArenaMentorCompleteResponse,
    ArenaProgressResponse,
    ArenaSessionResponse,
    ArenaStartResponse,
    AssessmentQuizSubmitRequest,
    BlockCompleteResponse,
    CallCompleteRequest,
    CallCompleteResponse,
    CallStartResponse,
    CapstoneEligibilityResponse,
    CapstoneVoiceSessionResponse,
    DevResetResponse,
    EnrollmentListItemResponse,
    EnrollmentResponse,
    GraduateResponse,
    InlineQuizSubmitRequest,
    LearnTimeIn,
    LearnTtsRequest,
    LessonPerformanceResponse,
    LessonStepAttemptRequest,
    LessonStepAttemptResponse,
    LessonStepVariantRequest,
    LessonStepVariantResponse,
    ModuleAssessmentMentorChatRequest,
    ModuleAssessmentMentorChatResponse,
    ModuleAssessmentStatusResponse,
    ModuleAssessmentVoiceSessionResponse,
    ModuleCompleteResponse,
    ModuleDetailResponse,
    ModulePracticeCompleteRequest,
    ModulePracticeCompleteResponse,
    ModulePracticeVoiceSessionResponse,
    PracticeReactRequest,
    PracticeReactResponse,
    ProgressOverviewResponse,
    QuizExplainRequest,
    QuizExplainResponse,
    QuizResultResponse,
    QuizSessionScoreRequest,
    ReadBlockTutorChatRequest,
    ReadBlockTutorChatResponse,
    RepHomeCoachingRequest,
    RepHomeCoachingResponse,
    SandboxSpokenScriptRequest,
    SandboxSpokenScriptResponse,
    SandboxTtsRequest,
    SoWhatGradeRequest,
    SoWhatGradeResponse,
)
from .service import HatchLearningService

logger = logging.getLogger(__name__)

router = APIRouter()


def _is_arena_module(module) -> bool:
    if getattr(module, "archetype", None) == "arena":
        return True
    bf = getattr(module, "block_flow", None) or []
    return isinstance(bf, list) and len(bf) > 0 and bf[0] == "arena_intro"


def _require_enrollment_for_module(data: HatchLearningData, user_id: str, module_id: UUID):
    """Load module + the learner's enrollment for that module's course (multi-course safe)."""
    module = data.get_module_by_id(module_id)
    if not module:
        raise HTTPException(status_code=404, detail="Module not found")
    enrollment = data.get_active_enrollment_for_course(str(user_id), module.course_id)
    if not enrollment:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return module, enrollment


def _raise_if_ambiguous(exc: BaseException) -> None:
    if isinstance(exc, AmbiguousEnrollmentError):
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _resolve_module_learning_access(
    data: "HatchLearningData",
    auth: AuthContext,
    module,
    course,
):
    """Authorize a rep/admin to use a module's voice assessment surfaces.

    Order of resolution (mirrors ``service._enrollment_for_module`` so learners who reach the
    assessment via library/admin previews — which may not have hit GET module-detail first —
    are never blocked with a confusing "no enrollment" error):

    1. Existing active enrollment → allowed.
    2. Admin previewing a course in their own org → allowed (no enrollment needed).
    3. Rep in the course org with no enrollment row → auto-enroll, then allowed.
       Graduated (or other non-active) rows are not reopened here — that requires
       an admin assign / explicit reactivate path.
    4. Otherwise → 403 with an actionable message.

    Returns the enrollment when one exists/was created (``None`` for admin org preview).
    Raises ``HTTPException`` when access is denied.
    """
    enrolled = data.get_active_enrollment_for_course(str(auth.user_id), module.course_id)
    if enrolled:
        return enrolled

    same_org = auth.org_id is not None and course.organization_id == auth.org_id

    # Admin previewing their own org's course — no enrollment required.
    if same_org and auth.is_admin:
        return None

    # First-time org member only — never reopen graduated via module access.
    if same_org:
        created = data.ensure_enrollment_for_course(
            str(auth.user_id), module.course_id, auth.org_id
        )
        if created:
            return created

    raise HTTPException(
        status_code=403,
        detail="You are not enrolled in this course. Ask your admin to assign it to you.",
    )


# --- Enrollment ---


@router.get("/enrollment", response_model=EnrollmentResponse)
def get_enrollment(
    user=Depends(get_current_user),
    enrollment_id: Optional[UUID] = Query(
        None,
        description="Specific enrollment (required when the learner has multiple active courses).",
    ),
    course_id: Optional[UUID] = Query(
        None,
        description="Resolve enrollment by course when enrollment_id is omitted.",
    ),
):
    """Get a Hatch enrollment with course overview (course-scoped when multi-enrolled)."""
    service = HatchLearningService()
    try:
        result = service.get_enrollment(
            str(user.id), enrollment_id=enrollment_id, course_id=course_id
        )
    except AmbiguousEnrollmentError as e:
        _raise_if_ambiguous(e)
        raise
    if not result:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return result


@router.post("/time")
def record_learn_time(payload: LearnTimeIn, user=Depends(get_current_user)):
    """Heartbeat minutes-on-task for Course Analytics. Caps at 90s per ping."""
    with get_db_session() as db:
        ok = HatchLearningData(db).record_time_event(
            str(user.id),
            seconds=payload.seconds,
            activity_type=payload.activity_type,
            module_id=payload.module_id,
            block_id=payload.block_id,
            enrollment_id=payload.enrollment_id,
        )
        if not ok:
            raise HTTPException(status_code=404, detail="Enrollment or module not found")
    return {"ok": True}


# Informational threshold for org setup progress (reps are never blocked from the app).
ORG_READINESS_DNA_PCT_MIN = 75


@router.get("/org-readiness")
def get_org_training_readiness(auth: AuthContext = Depends(get_auth_context)):
    """
    Org training readiness snapshot for dashboards and admin setup UX.

    Training is "ready" when Company Information health >= 75% AND at least one published
    course exists. Reps are never blocked from entering the app — they can explore
    Training Hub and other features while waiting for admin-assigned courses.
    """
    is_admin = bool(getattr(auth, "is_admin", False))
    try:
        org_id = getattr(auth, "org_id", None)
        if org_id is None:
            return {
                "dna_pct": 0,
                "has_published_course": False,
                "published_course_count": 0,
                "ready": False,
                "blocked": False,
                "is_admin": is_admin,
                "thresholds": {"dna_pct_min": ORG_READINESS_DNA_PCT_MIN},
            }

        dna_pct = 0
        published_count = 0
        with get_db_session() as db:
            from app.models.company_dna import CompanyDna

            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
            scores = getattr(dna, "health_scores", None) if dna else None
            if isinstance(scores, dict):
                try:
                    dna_pct = int(round(float(scores.get("overall", 0) or 0)))
                except (TypeError, ValueError):
                    dna_pct = 0

            published_count = (
                db.query(HatchCourse)
                .filter(
                    HatchCourse.organization_id == org_id,
                    HatchCourse.status == "published",
                )
                .count()
            )

        has_published_course = published_count > 0
        ready = dna_pct >= ORG_READINESS_DNA_PCT_MIN and has_published_course
        return {
            "dna_pct": dna_pct,
            "has_published_course": has_published_course,
            "published_course_count": published_count,
            "ready": ready,
            "blocked": False,
            "is_admin": is_admin,
            "thresholds": {"dna_pct_min": ORG_READINESS_DNA_PCT_MIN},
        }
    except Exception:
        logger.exception("org-readiness check failed; failing open")
        return {
            "dna_pct": 0,
            "has_published_course": False,
            "published_course_count": 0,
            "ready": False,
            "blocked": False,
            "is_admin": is_admin,
            "thresholds": {"dna_pct_min": ORG_READINESS_DNA_PCT_MIN},
        }


# --- Module ---


@router.get("/modules/{module_id}", response_model=ModuleDetailResponse)
async def get_module(module_id: UUID, user=Depends(get_current_user)):
    """Get module detail with content blocks and progress."""
    service = HatchLearningService()
    user_id = str(user.id)

    def _load():
        detail = service.get_module_detail(user_id, module_id)
        if not detail:
            return None, None
        with get_db_session() as db:
            from app.models.profiles import Profile

            prof = db.query(Profile).filter(Profile.id == user.id).first()
            org = prof.organization_id if prof else None
        return detail, org

    result, org_id = await run_in_threadpool(_load)
    if not result:
        raise HTTPException(status_code=404, detail="Module not found")
    if org_id:
        from app.features.hatch_learning.dynamic_content import (
            enrich_module_detail_with_dynamic_quizzes,
        )

        result = await enrich_module_detail_with_dynamic_quizzes(user_id, module_id, result, org_id)
    return result


@router.post("/modules/{module_id}/start", response_model=ModuleDetailResponse)
def start_module(module_id: UUID, user=Depends(get_current_user)):
    """Start a module, creating progress record if needed."""
    service = HatchLearningService()
    try:
        result = service.start_module(str(user.id), module_id)
    except ValueError as e:
        if str(e) == "previous_module_required":
            raise HTTPException(
                status_code=403,
                detail="Complete the previous section before starting this module.",
            ) from e
        raise
    if not result:
        raise HTTPException(status_code=404, detail="Module not found or no enrollment")
    return result


# --- Block Completion ---


@router.post("/blocks/{block_id}/complete", response_model=BlockCompleteResponse)
def complete_block(block_id: UUID, user=Depends(get_current_user)):
    """Mark a content block as completed (reading, etc.)."""
    service = HatchLearningService()
    result = service.complete_block(str(user.id), block_id)
    if not result:
        raise HTTPException(status_code=404, detail="Block not found or no enrollment")
    return result


# --- So What drill (Company Information grading) ---


@router.post("/activities/so-what/grade", response_model=SoWhatGradeResponse)
async def grade_so_what_activity(
    payload: SoWhatGradeRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Validate the starting feature (phase=feature) or grade a ladder answer
    (phase=ladder) against Company Information. Rejects gibberish / off-DNA answers.
    """
    from app.features.hatch_learning.so_what_grade import grade_so_what_answer

    phase = (payload.phase or "ladder").strip().lower()
    if phase not in {"feature", "ladder"}:
        raise HTTPException(status_code=400, detail="phase must be 'feature' or 'ladder'")
    if phase == "ladder" and not (payload.answer or "").strip():
        raise HTTPException(status_code=400, detail="answer is required for ladder grading")

    org_id = auth.org_id
    result = await grade_so_what_answer(
        organization_id=UUID(str(org_id)) if org_id else None,
        feature=payload.feature,
        level=payload.level,
        prompt=payload.prompt,
        answer=payload.answer,
        previous_answers=payload.previous_answers,
        phase=phase,
    )
    return SoWhatGradeResponse(**result)


# --- Lesson sequence practice / check ---


def _load_lesson_sequence_block(module_id: UUID, block_id: UUID, auth: AuthContext):
    """(content, enrollment_id | None, organization_id) for a learner-visible lesson block."""
    from app.features.hatch_courses.lesson_sequence import is_lesson_sequence_block

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        enrollment = _resolve_module_learning_access(data, auth, module, course)
        block = data.get_content_block_by_id(block_id)
        if not block or block.module_id != module_id:
            raise HTTPException(status_code=404, detail="Lesson not found in this module")
        if not is_lesson_sequence_block(block.block_type):
            raise HTTPException(status_code=400, detail="Block is not a lesson sequence")
        content = dict(block.content) if isinstance(block.content, dict) else {}
        return content, (enrollment.id if enrollment else None), course.organization_id


@router.post(
    "/modules/{module_id}/lesson-steps/variant",
    response_model=LessonStepVariantResponse,
)
async def create_lesson_step_variant(
    module_id: UUID,
    payload: LessonStepVariantRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """After a miss: a new item on the same key point (new scenario, wording, option order)."""
    from app.features.hatch_courses.lesson_sequence import find_step

    from .lesson_steps import build_practice_variant

    content, _, _ = await run_in_threadpool(
        _load_lesson_sequence_block, module_id, payload.block_id, auth
    )
    step = find_step(content, payload.step_id)
    if step is None:
        raise HTTPException(status_code=404, detail="Step not found")
    try:
        out = await build_practice_variant(
            content=content, step=step, question_id=payload.question_id, attempt=payload.attempt
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    return LessonStepVariantResponse(step_type=str(step.get("type") or ""), **out)


@router.post(
    "/modules/{module_id}/lesson-steps/attempt",
    response_model=LessonStepAttemptResponse,
)
async def submit_lesson_step_attempt(
    module_id: UUID,
    payload: LessonStepAttemptRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Grade a guided practice / open practice / check answer and record it for progress."""
    from app.features.hatch_courses.lesson_sequence import find_step

    from .lesson_steps import grade_open_practice, grade_step_answer, record_attempt

    content, enrollment_id, org_id = await run_in_threadpool(
        _load_lesson_sequence_block, module_id, payload.block_id, auth
    )
    step = find_step(content, payload.step_id)
    if step is None:
        raise HTTPException(status_code=404, detail="Step not found")
    step_type = str(step.get("type") or "")

    if step_type == "core_knowledge":
        visual = step.get("visual") if isinstance(step.get("visual"), dict) else {}
        hotspot_ids = {
            str(h.get("id")) for h in visual.get("hotspots") or [] if isinstance(h, dict)
        }
        if not payload.interaction or not visual:
            raise HTTPException(status_code=400, detail="This step has no answer to grade")
        if payload.hotspot_id and payload.hotspot_id not in hotspot_ids:
            raise HTTPException(status_code=404, detail="Hotspot not found")
        result = LessonStepAttemptResponse(step_type=step_type)
        question_id = payload.hotspot_id or None
        response_json = {
            "interaction": payload.interaction,
            "hotspot_id": payload.hotspot_id,
            "asset_id": visual.get("assetId"),
        }
    elif step_type == "open_practice":
        answer_text = (payload.response_text or "").strip()
        if not answer_text:
            raise HTTPException(status_code=400, detail="response_text is required")
        kp_text = next(
            (
                str(kp.get("text") or "")
                for kp in content.get("keyPoints") or []
                if isinstance(kp, dict) and kp.get("id") == step.get("keyPointId")
            ),
            "",
        )
        graded_step = {**step, **payload.variant.model_dump()} if payload.variant else step
        graded = await grade_open_practice(
            organization_id=org_id, step=graded_step, answer=answer_text, key_point_text=kp_text
        )
        result = LessonStepAttemptResponse(
            step_type=step_type,
            correct=bool(graded["passed"]),
            score=int(graded["score"]),
            feedback=graded.get("feedback") or "",
            tip=graded.get("tip") or "",
            exemplar=graded.get("exemplar") or "",
            criteria_met=list(graded.get("criteria_met") or []),
            key_point_id=str(step.get("keyPointId") or ""),
        )
        question_id = None
        response_json = {"text": answer_text}
        if payload.variant:
            response_json["variant"] = payload.variant.model_dump()
    elif step_type in ("guided_practice", "check"):
        try:
            graded = grade_step_answer(
                content,
                step_id=payload.step_id,
                question_id=payload.question_id,
                answer=payload.answer,
            )
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        result = LessonStepAttemptResponse(
            step_type=step_type,
            correct=bool(graded["correct"]),
            score=100 if graded["correct"] else 0,
            explanation=graded.get("explanation") or "",
            key_point_id=graded.get("key_point_id") or "",
        )
        question_id = graded.get("question_id") or None
        response_json = {"answer": payload.answer}
    else:
        raise HTTPException(status_code=400, detail="This step has no answer to grade")

    if enrollment_id is None:
        return result

    def _record():
        with get_db_session() as db:
            block = HatchLearningData(db).get_content_block_by_id(payload.block_id)
            record_attempt(
                db,
                organization_id=org_id,
                user_id=auth.user_id,
                enrollment_id=enrollment_id,
                block=block,
                step=step,
                question_id=question_id,
                key_point_id=result.key_point_id or None,
                correct=result.correct,
                score=float(result.score) if result.score is not None else None,
                response=response_json,
                feedback=result.model_dump(include={"feedback", "tip", "explanation"}),
            )

    try:
        await run_in_threadpool(_record)
        result.recorded = True
    except Exception:
        logger.exception("lesson step attempt record failed module=%s", module_id)
    return result


@router.get(
    "/modules/{module_id}/lesson-performance",
    response_model=LessonPerformanceResponse,
)
def get_lesson_performance(module_id: UUID, auth: AuthContext = Depends(get_auth_context)):
    """Per-key-point accuracy (first attempts) and weak areas for this learner's module."""
    from app.models.hatch_lesson_step_attempts import HatchLessonStepAttempt

    from .lesson_steps import summarize_performance

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        enrollment = _resolve_module_learning_access(data, auth, module, course)
        blocks = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .all()
        )
        if enrollment is None:
            return LessonPerformanceResponse(**summarize_performance([], blocks))
        try:
            with db.begin_nested():
                attempts = (
                    db.query(HatchLessonStepAttempt)
                    .filter(
                        HatchLessonStepAttempt.enrollment_id == enrollment.id,
                        HatchLessonStepAttempt.module_id == module_id,
                    )
                    .all()
                )
        except Exception:
            logger.exception("lesson performance query failed module=%s", module_id)
            attempts = []
        return LessonPerformanceResponse(**summarize_performance(attempts, blocks))


# --- Inline Quiz ---


@router.post(
    "/modules/{module_id}/inline-quiz/{block_id}/submit",
    response_model=QuizResultResponse,
)
def submit_inline_quiz(
    module_id: UUID,
    block_id: UUID,
    payload: InlineQuizSubmitRequest,
    user=Depends(get_current_user),
):
    """Submit answers for an inline quiz block."""
    service = HatchLearningService()
    result = service.submit_inline_quiz(
        str(user.id),
        module_id,
        block_id,
        payload.answers,
        idempotency_key=payload.idempotency_key,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Quiz block not found or no enrollment")
    return result


# --- Assessment Quiz ---


@router.post(
    "/modules/{module_id}/quiz/submit",
    response_model=QuizResultResponse,
)
def submit_assessment_quiz(
    module_id: UUID,
    payload: AssessmentQuizSubmitRequest,
    user=Depends(get_current_user),
):
    """Submit answers for the module assessment quiz."""
    service = HatchLearningService()
    result = service.submit_assessment_quiz(
        str(user.id), module_id, payload.answers, idempotency_key=payload.idempotency_key
    )
    if not result:
        raise HTTPException(status_code=404, detail="Assessment not found or no enrollment")
    return result


# --- Milestone Call ---


@router.post(
    "/modules/{module_id}/milestone-call/start",
    response_model=CallStartResponse,
)
def start_milestone_call(
    module_id: UUID,
    user=Depends(get_current_user),
):
    """Start a milestone call for a module."""
    service = HatchLearningService()
    result = service.start_milestone_call(str(user.id), module_id)
    if not result:
        raise HTTPException(status_code=404, detail="Module not found or no milestone call")
    return result


@router.post(
    "/modules/{module_id}/milestone-call/complete",
    response_model=CallCompleteResponse,
)
def complete_milestone_call(
    module_id: UUID,
    payload: CallCompleteRequest,
    user=Depends(get_current_user),
):
    """Complete a milestone call with results."""
    service = HatchLearningService()
    result = service.complete_milestone_call(
        str(user.id),
        module_id,
        score=payload.score,
        objectives_met=payload.objectives_met,
        duration_seconds=payload.duration_seconds,
    )
    if not result:
        raise HTTPException(status_code=404, detail="No active call or enrollment")
    return result


# --- Inline Call ---


@router.post(
    "/modules/{module_id}/inline-call/{block_id}/start",
    response_model=CallStartResponse,
)
def start_inline_call(
    module_id: UUID,
    block_id: UUID,
    user=Depends(get_current_user),
):
    """Start an inline call for a specific block."""
    service = HatchLearningService()
    result = service.start_inline_call(str(user.id), module_id, block_id)
    if not result:
        raise HTTPException(status_code=404, detail="Call block not found or no enrollment")
    return result


@router.post(
    "/modules/{module_id}/inline-call/{block_id}/complete",
    response_model=CallCompleteResponse,
)
def complete_inline_call(
    module_id: UUID,
    block_id: UUID,
    payload: CallCompleteRequest,
    user=Depends(get_current_user),
):
    """Complete an inline call with results."""
    service = HatchLearningService()
    result = service.complete_inline_call(
        str(user.id),
        module_id,
        block_id,
        score=payload.score,
        objectives_met=payload.objectives_met,
        duration_seconds=payload.duration_seconds,
    )
    if not result:
        raise HTTPException(status_code=404, detail="No active call or enrollment")
    return result


# --- Module practice (Apply what you learned) ---


@router.post(
    "/modules/{module_id}/module-practice/start",
    response_model=CallStartResponse,
)
def start_module_practice_route(module_id: UUID, user=Depends(get_current_user)):
    """Start voice session for end-of-module practice (when enabled in module metadata)."""
    service = HatchLearningService()
    result = service.start_module_practice(str(user.id), module_id)
    if not result:
        raise HTTPException(
            status_code=404,
            detail="Module practice is not enabled for this module or enrollment is missing.",
        )
    return result


# --- Module Completion ---


@router.post(
    "/modules/{module_id}/module-practice/complete",
    response_model=ModulePracticeCompleteResponse,
)
def complete_module_practice(
    module_id: UUID,
    payload: ModulePracticeCompleteRequest,
    user=Depends(get_current_user),
):
    """Record score for end-of-module voice practice gate."""
    service = HatchLearningService()
    result = service.complete_module_practice(
        str(user.id), module_id, score=payload.score, passed=payload.passed
    )
    if not result:
        raise HTTPException(status_code=404, detail="Module not found or no enrollment")
    return result


@router.post(
    "/modules/{module_id}/complete",
    response_model=ModuleCompleteResponse,
)
def complete_module(
    module_id: UUID,
    user=Depends(get_current_user),
):
    """Mark a module as completed."""
    service = HatchLearningService()
    try:
        result = service.complete_module(str(user.id), module_id)
    except ValueError as e:
        if str(e) == "module_practice_required":
            raise HTTPException(
                status_code=400,
                detail="Complete the Apply What You Learned practice call first.",
            ) from e
        if str(e) == "module_assessment_required":
            raise HTTPException(
                status_code=400,
                detail=(
                    "Finish the live voice assessment for this module first, "
                    "then continue — that unlocks the next module."
                ),
            ) from e
        if str(e) == "module_assessment_failed":
            raise HTTPException(
                status_code=400,
                detail=(
                    "Your module assessment score is below the passing bar. "
                    "Retry the assessment call, then continue."
                ),
            ) from e
        if str(e) == "module_assessment_scoring":
            raise HTTPException(
                status_code=400,
                detail=(
                    "We're still scoring your assessment. Wait a moment, then try Continue again."
                ),
            ) from e
        if str(e) == "module_score_failed":
            raise HTTPException(
                status_code=400,
                detail=(
                    "You need a higher score on this module's quizzes and activities "
                    "before you can pass. Retry the module, then continue."
                ),
            ) from e
        raise
    if not result:
        raise HTTPException(status_code=404, detail="Module not found or no enrollment")
    return result


@router.get("/enrollments", response_model=list[EnrollmentListItemResponse])
def list_hatch_enrollments(
    user=Depends(get_current_user),
    view: Optional[str] = Query(
        "summary",
        description="`summary` omits module outlines (home/programs). Use `outline` for full module list.",
    ),
):
    """All active course enrollments for the current user (for course switcher)."""
    service = HatchLearningService()
    return service.list_enrollments(str(user.id), view=view or "summary")


# --- Progress ---


@router.get("/progress")
def get_progress(
    user=Depends(get_current_user),
    enrollment_id: Optional[UUID] = Query(
        None,
        description="Enrollment to load. Required when the learner has multiple active courses.",
    ),
    course_id: Optional[UUID] = Query(
        None,
        description="Resolve enrollment by course (library / multi-course home).",
    ),
    view: Optional[str] = Query(
        None,
        description="Use `course_map` for a minimal module list (home course map).",
    ),
):
    """Get overall learning progress for one enrollment (scoped when multi-enrolled)."""
    service = HatchLearningService()
    try:
        if (view or "").strip().lower() == "course_map":
            result = service.get_progress_course_map(str(user.id), enrollment_id, course_id)
        else:
            result = service.get_progress(str(user.id), enrollment_id, course_id)
    except AmbiguousEnrollmentError as e:
        _raise_if_ambiguous(e)
        raise
    if not result:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return result


# ─── AI Coach ────────────────────────────────────────────────────────


def _pick_best_score(m: "RepHomeModuleSnapshot") -> Optional[float]:
    """Return the first non-None score signal from a module snapshot."""
    for val in (
        m.module_score,
        m.voice_score,
        m.assessment_quiz_score,
        m.mcq_score,
        m.activity_score,
    ):
        if val is not None:
            return val
    return None


def _fallback_rep_home_coaching(payload: RepHomeCoachingRequest) -> RepHomeCoachingResponse:
    """
    Rule-based fallback used when OpenAI is unavailable or returns bad JSON.
    Derives weak module and basic plan from raw scores without calling the AI.
    """
    # Find the completed module with the lowest score
    completed_with_scores = [
        m
        for m in payload.modules_snapshot
        if m.progress_status == "completed" and _pick_best_score(m) is not None
    ]

    if completed_with_scores:
        weakest = min(completed_with_scores, key=lambda m: _pick_best_score(m) or 0)
        weak_module = weakest.title
        avg = sum(_pick_best_score(m) or 0 for m in completed_with_scores) / len(
            completed_with_scores
        )
    else:
        weak_module = "Getting Started"
        avg = payload.gamification_avg_score or 0

    total_sessions = payload.practice_sessions_total

    # Derive difficulty from avg score and session count
    if total_sessions < 3 or avg < 45:
        difficulty = "beginner"
    elif avg < 75:
        difficulty = "intermediate"
    else:
        difficulty = "advanced"

    # Derive DISC type from module name keywords
    name = weak_module.lower()
    if any(k in name for k in ("closing", "pitch", "impact")):
        disc_type = "driver"
    elif any(k in name for k in ("rapport", "discovery", "follow")):
        disc_type = "steady"
    elif any(k in name for k in ("icp", "solution", "company")):
        disc_type = "conscientious"
    else:
        disc_type = "steady" if total_sessions < 3 else "conscientious"

    disc_label = disc_type.replace("_", " ").title()
    diff_label = difficulty.title()

    if total_sessions < 3:
        reason = f"Start with a {diff_label.lower()} {disc_label} buyer to build confidence on {weak_module}."
    elif avg < 45:
        reason = f"Your {weak_module} score needs work — practice it with a {disc_label} buyer."
    elif avg < 75:
        reason = f"Push {weak_module} with a {disc_label} buyer at {diff_label.lower()} difficulty."
    else:
        reason = (
            f"Stress-test {weak_module} against a demanding {disc_label} buyer "
            f"at {diff_label.lower()} difficulty."
        )

    return RepHomeCoachingResponse(
        weak_module=weak_module,
        disc_type=disc_type,
        difficulty=difficulty,
        reason=reason,
        scenario_title=f"{diff_label} · {disc_label} buyer — {weak_module}",
        buyer_snapshot=(
            f"Picture a {disc_label} buyer on the other end of the line — you'll want to match their tempo, "
            f"respect how they process information, and stay clear under pressure while you sharpen {weak_module}."
        ),
        coaching_summary=(
            f"I'm pointing you at {weak_module} because that's where you'll get the most lift right now. "
            f"In this run, you'll rehearse with a {disc_label} buyer at {diff_label.lower()} difficulty: "
            "keep discovery tight, tie what you hear to business impact, and land one crisp next step before you wrap."
        ),
        do_this_next=[
            f"Open with why you're on the call and how it connects to {weak_module}",
            "After each answer they give, ask one deeper follow-up before you pitch",
            "When they push back, answer with proof or a story — not by talking louder",
            "Before you hang up, agree on a next step with an owner and a timeframe",
        ],
        practice_script_starter=(
            "Thanks for the time — I want to be respectful of your schedule. "
            f"Can I ask how you're thinking about {weak_module} right now so we focus on what matters to you?"
        ),
        success_checks=[
            "You mirrored their priorities in your recap",
            "You addressed at least one objection without rushing",
            "You left with a mutual action item",
        ],
    )


@router.post("/rep-home/coaching-brief", response_model=RepHomeCoachingResponse)
async def rep_home_coaching_brief(
    payload: RepHomeCoachingRequest,
    user=Depends(get_current_user),
):
    """
    AI-powered coaching plan for the rep home modal.
    The AI receives raw module scores and decides: weak_module, disc_type,
    difficulty, reason, and all coaching copy. No pre-decided fields from frontend.
    Falls back to rule-based logic if OpenAI is unavailable.
    """
    _ = user

    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    if not api_key or str(api_key).strip() in ("", "your_openai_key_here"):
        logger.warning("rep_home_coaching_brief: OpenAI not configured, using fallback")
        return _fallback_rep_home_coaching(payload)

    # ── Build module breakdown text ──────────────────────────────────
    modules_lines: list[str] = []
    for m in payload.modules_snapshot:
        score = _pick_best_score(m)
        score_str = f"{round(score)}/100" if score is not None else "no score yet"
        progress_pct = (
            f"{round((m.blocks_completed / m.blocks_total) * 100)}%"
            if m.blocks_total and m.blocks_total > 0
            else "n/a"
        )
        modules_lines.append(
            f"- {m.title}: status={m.progress_status}, score={score_str}, progress={progress_pct}"
        )

    modules_text = "\n".join(modules_lines) if modules_lines else "No modules started yet."

    overall_score_str = (
        f"{round(payload.gamification_avg_score)}/100"
        if payload.gamification_avg_score is not None
        else "no score yet"
    )

    # ── System prompt ────────────────────────────────────────────────
    from app.prompts.coach_voice import COACH_VOICE_RULES

    system = f"""You are a sales manager building a practice plan for one of your reps on SalesNest Hatch.

You analyze their module scores, voice practice history, and course progress to select a targeted practice scenario and write a personalized coaching plan.

{COACH_VOICE_RULES}

You must respond with a valid JSON object and NOTHING else. No markdown, no code fences, no explanation outside the JSON.

The JSON must have exactly these keys:
{{
  "weak_module": "the module name the rep most needs to work on",
  "disc_type": "driver | influencer | steady | conscientious",
  "difficulty": "beginner | intermediate | advanced",
  "reason": "ONE short sentence (max ~20 words) to YOU: why practice this now — second person only; no multi-sentence explanations",
  "scenario_title": "short, vivid title for the practice (can be third person for the scenario name)",
  "buyer_snapshot": "2-3 sentences to YOU: what this buyer will feel like on the call and what to watch for",
  "coaching_summary": "3-5 sentences to YOU: concrete coaching on their weak area — speak as their coach",
  "do_this_next": ["imperative steps for YOU, e.g. Open with...", "Ask...", "When they..."],
  "practice_script_starter": "words YOU can say verbatim to open the call (first person as the rep)",
  "success_checks": ["You'll know it went well when you...", "..."]
}}

DISC type selection rules:
- driver: rep needs to practice pressure situations, ROI conversations, or closing
- influencer: rep needs to practice excitement-building or big-picture pitching
- steady: rep needs to build confidence, rapport, or low-pressure discovery skills
- conscientious: rep needs to handle skepticism, data questions, or detailed objections

Difficulty selection rules:
- beginner: fewer than 3 total sessions, OR overall avg score below 45, OR no completed modules
- intermediate: overall avg score 45-74
- advanced: overall avg score 75 or above

Focus area selection rules:
- Find the COMPLETED module with the lowest score — that is the weak_module
- If no modules are completed yet, set weak_module to "Getting Started", disc_type to "steady", difficulty to "beginner"
- Never use an in-progress or not_started module as the weak_module

Voice (critical):
- Write as the rep's personal coach speaking directly to them. Use "you" and "your" everywhere.
- Never write "the rep" or third-person report language. Sound warm, clear, and action-oriented.
- scenario_title can be punchy; reason, buyer_snapshot, and coaching_summary should feel like you're in their corner.

Tone: direct, encouraging, specific — like a manager in a 1:1, not a generic AI summary."""

    # ── User prompt ──────────────────────────────────────────────────
    user_prompt = (
        f"Analyze this sales rep's training data and return a personalized coaching plan as JSON:\n\n"
        f"COURSE PROGRESS: {payload.course_progress_percent:.0f}% complete\n"
        f"TOTAL PRACTICE SESSIONS: {payload.practice_sessions_total}\n"
        f"OVERALL GAMIFICATION AVG SCORE: {overall_score_str}\n\n"
        f"MODULE BREAKDOWN:\n{modules_text}\n\n"
        "Instructions:\n"
        "1. Find the completed module with the lowest score — that is your weak_module\n"
        "2. If no completed modules exist, use weak_module='Getting Started', disc_type='steady', difficulty='beginner'\n"
        "3. Choose disc_type based on what skill gap that module represents\n"
        "4. Set difficulty from the overall avg score and session count\n"
        "5. Write reason as ONE short sentence that references the actual score or gap\n"
        "6. Make do_this_next and success_checks specific to the weak_module, not generic\n"
        "7. Use second person (you/your) in reason, buyer_snapshot, coaching_summary, list items, and success_checks\n\n"
        "Return only the JSON object."
    )

    # ── Call OpenAI via existing helper ─────────────────────────────
    try:
        raw = await openai_chat_json(
            system,
            user_prompt,
            model=settings.DEFAULT_CHAT_MODEL,
            temperature=0.35,
            timeout=75.0,
        )

        # Validate and sanitise enum fields — guard against hallucinated values
        valid_disc = {"driver", "influencer", "steady", "conscientious"}
        valid_diff = {"beginner", "intermediate", "advanced"}

        if raw.get("disc_type") not in valid_disc:
            raw["disc_type"] = "conscientious"
        if raw.get("difficulty") not in valid_diff:
            raw["difficulty"] = "beginner"

        # Ensure list fields are non-empty lists
        for field in ("do_this_next", "success_checks"):
            if not isinstance(raw.get(field), list) or len(raw[field]) == 0:
                raw[field] = [
                    "Review your recent session feedback and identify one specific gap to work on."
                ]

        # Ensure all required string fields are present
        for field in (
            "weak_module",
            "reason",
            "scenario_title",
            "buyer_snapshot",
            "coaching_summary",
            "practice_script_starter",
        ):
            if not raw.get(field):
                logger.warning(
                    "rep_home_coaching_brief: AI response missing field '%s', using fallback", field
                )
                return _fallback_rep_home_coaching(payload)

        return RepHomeCoachingResponse.model_validate(raw)

    except ValueError as e:
        logger.warning("rep_home_coaching_brief: bad AI response: %s", e)
        return _fallback_rep_home_coaching(payload)
    except Exception:
        logger.exception("rep_home_coaching_brief: unexpected error, using fallback")
        return _fallback_rep_home_coaching(payload)


# --- Capstone (final voice exam; curriculum-informed customer roleplay) ---


def _capstone_eligibility_payload(
    user_id: str,
    *,
    enrollment_id: Optional[UUID] = None,
    course_id: Optional[UUID] = None,
) -> Optional[CapstoneEligibilityResponse]:
    with get_db_session() as db:
        data = HatchLearningData(db)
        enrollment = data.resolve_enrollment(
            user_id, enrollment_id=enrollment_id, course_id=course_id
        )
        if not enrollment:
            return None
        modules = data.get_course_modules(enrollment.course_id)
        if not modules:
            return CapstoneEligibilityResponse(
                eligible=False,
                reason="No modules in course",
                passing_score=DEFAULT_CAPSTONE_PASS_SCORE,
                total_modules=0,
            )
        ordered = sorted(modules, key=lambda m: m.order_index)
        progress_map = {str(p.module_id): p for p in data.get_all_module_progress(enrollment.id)}
        last = ordered[-1]

        if len(ordered) == 1:
            p0 = progress_map.get(str(ordered[0].id))
            st = (p0.status if p0 else None) or "not_started"
            eligible = st == "completed"
            reason = (
                None if eligible else "Complete the module content before the certification call."
            )
        else:
            prior = ordered[:-1]
            eligible = True
            for m in prior:
                p = progress_map.get(str(m.id))
                st = (p.status if p else None) or "not_started"
                if st != "completed":
                    eligible = False
                    break
            reason = (
                None
                if eligible
                else "Complete all modules before the final certification call (except the last if it is only the exam)."
            )
        digest = build_curriculum_digest_from_modules(modules)
        preview = digest[:720] + "…" if len(digest) > 720 else digest
        if len(ordered) > 1:
            done_prior = sum(
                1
                for m in ordered[:-1]
                if progress_map.get(str(m.id)) and progress_map[str(m.id)].status == "completed"
            )
        else:
            done_prior = (
                1
                if (
                    progress_map.get(str(ordered[0].id))
                    and progress_map[str(ordered[0].id)].status == "completed"
                )
                else 0
            )
        return CapstoneEligibilityResponse(
            eligible=eligible,
            reason=reason,
            passing_score=DEFAULT_CAPSTONE_PASS_SCORE,
            total_modules=len(ordered),
            modules_completed_before_final=done_prior,
            last_module_title=last.title,
            digest_preview=preview if digest else None,
        )


@router.get("/capstone/eligibility", response_model=CapstoneEligibilityResponse)
def capstone_eligibility(
    user=Depends(get_current_user),
    enrollment_id: Optional[UUID] = Query(None),
    course_id: Optional[UUID] = Query(None),
):
    try:
        payload = _capstone_eligibility_payload(
            str(user.id), enrollment_id=enrollment_id, course_id=course_id
        )
    except AmbiguousEnrollmentError as e:
        _raise_if_ambiguous(e)
        raise
    if not payload:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return payload


@router.post("/capstone/voice-session", response_model=CapstoneVoiceSessionResponse)
async def capstone_start_voice_session(
    user=Depends(get_current_user),
    token: str = Depends(get_token),
    enrollment_id: Optional[UUID] = Query(None),
    course_id: Optional[UUID] = Query(None),
):
    try:
        check = _capstone_eligibility_payload(
            str(user.id), enrollment_id=enrollment_id, course_id=course_id
        )
        if not check:
            raise HTTPException(status_code=404, detail="No active enrollment found")
        if not check.eligible:
            raise HTTPException(
                status_code=400, detail=check.reason or "Not eligible for certification call"
            )

        with get_db_session() as db:
            data = HatchLearningData(db)
            enrollment = data.resolve_enrollment(
                str(user.id), enrollment_id=enrollment_id, course_id=course_id
            )
            if not enrollment:
                raise HTTPException(status_code=404, detail="No active enrollment found")
            modules = data.get_course_modules(enrollment.course_id)
    except AmbiguousEnrollmentError as e:
        _raise_if_ambiguous(e)
        raise

    digest = build_curriculum_digest_from_modules(modules)
    meta = {
        "mode": "hatch_capstone",
        "call_direction": "outbound",
        "training_case": "typical",
        "hatch_curriculum_digest": digest,
        "scenario_title": "Hatch certification call",
        "capstone_passing_score": DEFAULT_CAPSTONE_PASS_SCORE,
        "opening_line": (
            "Hi — this is a bit last minute, but I wanted to run through a few things "
            "before we commit. Do you have a few minutes?"
        ),
    }
    engine = TrainingEngine(token=token)
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(user.id),
            persona_id=None,
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise HTTPException(status_code=500, detail="Could not create training session")
    return CapstoneVoiceSessionResponse(
        session_id=str(created.id),
        passing_score=DEFAULT_CAPSTONE_PASS_SCORE,
    )


MODULE_ASSESSMENT_PASSING_SCORE = MIN_PASS_PERCENT


def _module_assessment_digest(module) -> str:
    purpose = (MODULE_PURPOSES.get(module.title) or "").strip()
    parts = [
        f"Module: {module.title}",
        f"Description: {(module.description or '').strip() or 'N/A'}",
    ]
    if purpose:
        parts.append(f"Skills and focus:\n{purpose}")
    return "\n\n".join(parts)


@router.post(
    "/modules/{module_id}/voice-session",
    response_model=ModuleAssessmentVoiceSessionResponse,
)
async def hatch_module_assessment_voice_session(
    module_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Start a voice training session scoped to one Hatch module (prospect roleplay)."""
    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)
        all_blocks = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .order_by(HatchModuleContentBlock.order_index.asc())
            .all()
        )
        assessment_block = next(
            (b for b in all_blocks if b.block_type == "module_assessment"),
            None,
        )
        if not assessment_block or not assessment_block.content:
            raise HTTPException(
                status_code=404,
                detail="Module assessment block not found for this module",
            )
        raw_payload = assessment_block.content
        base_payload = dict(raw_payload) if isinstance(raw_payload, dict) else {}

        from hatch.module_assessment.certification import (
            build_certification_voice_instructions,
            default_opening_line,
        )
        from hatch.module_assessment.variants import (
            apply_variant_to_assessment_payload,
            buyer_context_appendix,
            select_variant,
        )
        from hatch.module_assessment.voice_digest import build_module_lesson_digest

        prior_attempts = (
            db.query(TrainingSession.id)
            .filter(TrainingSession.user_id == str(auth.user_id))
            .filter(TrainingSession.status == "completed")
            .filter(text("(training_sessions.metadata->>'mode') = 'hatch_module_assessment'"))
            .filter(
                text("(training_sessions.metadata->>'module_id') = :mid").bindparams(
                    mid=str(module_id)
                )
            )
            .count()
        )
        attempt_number = prior_attempts + 1
        variant, variant_index = select_variant(base_payload, attempt_number=attempt_number)
        payload = apply_variant_to_assessment_payload(base_payload, variant)

        module_title = module.title
        scenario_title = str(payload.get("scenarioTitle") or "").strip() or (
            f"Hatch module assessment — {module_title}"
        )
        objectives = base_payload.get("objectives") or []
        obj_lines: list[str] = []
        if isinstance(objectives, list):
            for o in objectives:
                if isinstance(o, str) and o.strip():
                    obj_lines.append(o.strip())
        obj_block = "\n".join(f"- {line}" for line in obj_lines) if obj_lines else ""
        lesson_digest = build_module_lesson_digest(all_blocks)
        digest_parts: list[str] = []
        if lesson_digest:
            digest_parts.append("What the rep studied in this module:\n" + lesson_digest)
        if obj_block:
            digest_parts.append("The rep should be able to:\n" + obj_block)
        cert_extra = build_certification_voice_instructions(base_payload, lesson_digest)
        if cert_extra:
            digest_parts.append(cert_extra)
        variant_appendix = buyer_context_appendix(variant)
        if variant_appendix:
            digest_parts.append(variant_appendix)
        digest = "\n\n".join(digest_parts) if digest_parts else _module_assessment_digest(module)

        try:
            passing = int(base_payload.get("passingScore") or MODULE_ASSESSMENT_PASSING_SCORE)
        except (TypeError, ValueError):
            passing = MODULE_ASSESSMENT_PASSING_SCORE
        passing = max(MODULE_ASSESSMENT_PASSING_SCORE, passing)

        prospect_nm = str(payload.get("prospectName") or "").strip() or "Prospect"
        prospect_rl = sanitize_prospect_role(str(payload.get("prospectRole") or ""))
        training_case = "typical"
        raw_tcase = base_payload.get("trainingCase")
        if isinstance(raw_tcase, str) and raw_tcase.strip():
            from app.voice.training_call_case import normalize_training_case

            training_case = normalize_training_case(raw_tcase)

        meta = {
            "mode": "hatch_module_assessment",
            "module_id": str(module_id),
            "module_title": module_title,
            "call_direction": "outbound",
            "training_case": training_case,
            "assessment_attempt_number": attempt_number,
            "assessment_variant_index": variant_index if variant else None,
            "hatch_curriculum_digest": digest,
            "scenario_title": scenario_title,
            "capstone_passing_score": passing,
            "prospect_name": prospect_nm,
            "prospect_role": prospect_rl,
            "opening_line": (
                # Stored for inbound / UI context only. LiveKit outbound ignores this
                # (trainee is the sales rep and opens after a brief callee pickup).
                default_opening_line()
                if isinstance(getattr(module, "module_metadata", None), dict)
                and (module.module_metadata or {}).get("company_dna_module")
                else (
                    "Hey — glad you picked up, I had a few questions before I made a decision. Got a minute?"
                )
            ),
            "lesson_digest": lesson_digest[:8000] if lesson_digest else None,
            "scenario_brief": str(payload.get("scenarioBrief") or "").strip() or None,
            "certification_questions": base_payload.get("certificationQuestions"),
        }
        if variant:
            meta["buyer_personality"] = variant.get("buyerPersonality")
            meta["primary_objection"] = variant.get("primaryObjection")

    engine = TrainingEngine(token=token)
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(auth.user_id),
            persona_id=None,
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise HTTPException(status_code=500, detail="Could not create training session")
    return ModuleAssessmentVoiceSessionResponse(
        session_id=str(created.id),
        module_title=module_title,
        passing_score=passing,
    )


@router.post(
    "/modules/{module_id}/practice-voice-session",
    response_model=ModulePracticeVoiceSessionResponse,
)
async def hatch_module_practice_voice_session(
    module_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Start an unscored supervised practice call before module certification."""
    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)
        all_blocks = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .order_by(HatchModuleContentBlock.order_index.asc())
            .all()
        )
        practice_block = next(
            (b for b in all_blocks if b.block_type == "module_practice_call"),
            None,
        )
        if not practice_block or not practice_block.content:
            raise HTTPException(
                status_code=404,
                detail="Supervised practice block not found for this module",
            )
        payload = dict(practice_block.content) if isinstance(practice_block.content, dict) else {}

        from hatch.module_assessment.voice_digest import build_module_lesson_digest
        from hatch.module_practice.practice_voice import (
            build_supervised_practice_voice_instructions,
        )

        module_title = module.title
        scenario_title = str(payload.get("scenarioTitle") or "").strip() or (
            f"Supervised practice — {module_title}"
        )
        pattern = payload.get("responsePattern") or []
        pattern_lines: list[str] = []
        if isinstance(pattern, list):
            for line in pattern:
                if isinstance(line, str) and line.strip():
                    pattern_lines.append(line.strip())
        lesson_digest = build_module_lesson_digest(all_blocks)
        digest_parts: list[str] = []
        if lesson_digest:
            digest_parts.append("What the rep studied in this module:\n" + lesson_digest)
        if pattern_lines:
            digest_parts.append(
                "Practice focus for this call:\n" + "\n".join(f"- {x}" for x in pattern_lines)
            )
        practice_extra = build_supervised_practice_voice_instructions(payload, lesson_digest)
        if practice_extra:
            digest_parts.append(practice_extra)
        digest = "\n\n".join(digest_parts) if digest_parts else _module_assessment_digest(module)

        prospect_nm = str(payload.get("prospectName") or "").strip() or "Prospect"
        prospect_rl = sanitize_prospect_role(str(payload.get("prospectRole") or ""))

        meta = {
            "mode": "hatch_module_practice",
            "module_id": str(module_id),
            "block_id": str(practice_block.id),
            "module_title": module_title,
            "call_direction": "outbound",
            "training_case": "best_case",
            "hatch_curriculum_digest": digest,
            "scenario_title": scenario_title,
            "prospect_name": prospect_nm,
            "prospect_role": prospect_rl,
            "opening_line": (
                "Hey — thanks for making time. I've been thinking about what we talked about — "
                "got a minute?"
            ),
            "lesson_digest": lesson_digest[:8000] if lesson_digest else None,
            "scenario_brief": str(payload.get("scenarioBrief") or "").strip() or None,
            "practice_response_pattern": pattern_lines[:3],
            "primary_objection": str(payload.get("primaryObjection") or "").strip() or None,
            "skip_scoring": True,
        }

    engine = TrainingEngine(token=token)
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(auth.user_id),
            persona_id=None,
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise HTTPException(status_code=500, detail="Could not create training session")
    return ModulePracticeVoiceSessionResponse(
        session_id=str(created.id),
        module_title=module_title,
    )


def _lesson_open_practice(content: Any) -> Dict[str, Any]:
    steps = content.get("steps") if isinstance(content, dict) else None
    if not isinstance(steps, list):
        return {}
    for step in steps:
        if isinstance(step, dict) and str(step.get("type") or "") == "open_practice":
            return step
    return {}


def _lesson_core_text(content: Any) -> str:
    steps = content.get("steps") if isinstance(content, dict) else None
    if not isinstance(steps, list):
        return ""
    for step in steps:
        if isinstance(step, dict) and str(step.get("type") or "") == "core_knowledge":
            from app.features.hatch_courses.lesson_sequence import core_knowledge_text

            return core_knowledge_text(step)
    return ""


@router.post(
    "/modules/{module_id}/lessons/{block_id}/practice-voice-session",
    response_model=ModulePracticeVoiceSessionResponse,
)
async def hatch_lesson_practice_voice_session(
    module_id: UUID,
    block_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    token: str = Depends(get_token),
):
    """Start an unscored voice conversation for one lesson's practice step."""
    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)
        block = (
            db.query(HatchModuleContentBlock)
            .filter(
                HatchModuleContentBlock.id == block_id,
                HatchModuleContentBlock.module_id == module_id,
            )
            .first()
        )
        if (
            not block
            or block.block_type != "lesson_sequence"
            or not isinstance(block.content, dict)
        ):
            raise HTTPException(status_code=404, detail="Lesson not found")
        content = dict(block.content)
        practice = _lesson_open_practice(content)
        lesson_title = str(content.get("title") or module.title).strip()
        scenario = str(practice.get("scenario") or "").strip()
        prompt = str(practice.get("prompt") or "").strip()
        criteria = [str(c).strip() for c in (practice.get("criteria") or []) if str(c).strip()]
        core = _lesson_core_text(content)
        opening = (
            scenario
            if scenario.endswith(("?", ".", "!"))
            else (scenario or "I want to understand which option actually fits what I need.")
        )
        digest_parts = [
            f"Lesson: {lesson_title}",
            "You are the customer in this practice conversation. Stay in character.",
            "Ask follow-up questions. Do not agree automatically.",
            "Only treat product claims as settled when the rep uses verified lesson facts.",
        ]
        if scenario:
            digest_parts.append(f"Customer situation:\n{scenario}")
        if prompt:
            digest_parts.append(f"What the rep must practice:\n{prompt}")
        if criteria:
            digest_parts.append("A strong rep will:\n" + "\n".join(f"- {c}" for c in criteria[:4]))
        if core:
            digest_parts.append("Verified lesson facts the rep studied:\n" + core[:4000])
        meta = {
            "mode": "hatch_lesson_practice",
            "module_id": str(module_id),
            "block_id": str(block_id),
            "module_title": module.title,
            "call_direction": "inbound",
            "training_case": "best_case",
            "hatch_curriculum_digest": "\n\n".join(digest_parts),
            "scenario_title": lesson_title,
            "prospect_name": "Customer",
            "prospect_role": sanitize_prospect_role("Customer"),
            "opening_line": opening[:400],
            "lesson_digest": core[:8000] if core else None,
            "scenario_brief": scenario or prompt or None,
            "skip_scoring": True,
        }

    engine = TrainingEngine(token=token)
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(auth.user_id),
            persona_id=None,
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise HTTPException(status_code=500, detail="Could not create training session")
    return ModulePracticeVoiceSessionResponse(
        session_id=str(created.id),
        module_title=str(content.get("title") or module.title),
    )


@router.get(
    "/modules/{module_id}/assessment-status",
    response_model=ModuleAssessmentStatusResponse,
)
def hatch_module_assessment_status(module_id: UUID, auth: AuthContext = Depends(get_auth_context)):
    """Best score and session id for prior module voice assessments (training_sessions metadata)."""
    user_uuid = auth.user_id
    mid = str(module_id)
    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)

        sessions = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.user_id == user_uuid)
            .filter(TrainingSession.status == "completed")
            .filter(text("(training_sessions.metadata->>'mode') = 'hatch_module_assessment'"))
            .filter(text("(training_sessions.metadata->>'module_id') = :mid").bindparams(mid=mid))
            .order_by(TrainingSession.started_at.desc())
            .all()
        )
        if not sessions:
            return ModuleAssessmentStatusResponse(
                completed=False,
                best_score=None,
                session_id=None,
            )

        service = HatchLearningService()
        best_score = service._module_assessment_best_score(db, str(user_uuid), module_id)

        from app.models.session_report_cards import SessionReportCard

        best_session_id: Optional[str] = None
        if best_score is not None:
            for s in sessions:
                row_score = getattr(s.scores, "overall_score", None) if s.scores else None
                card = (
                    db.query(SessionReportCard.overall_score)
                    .filter(SessionReportCard.session_id == s.id)
                    .first()
                )
                card_score = card[0] if card else None
                for cand in (row_score, card_score):
                    if cand is None:
                        continue
                    try:
                        if int(round(float(cand))) == best_score:
                            best_session_id = str(s.id)
                            break
                    except (TypeError, ValueError):
                        continue
                if best_session_id:
                    break

        return ModuleAssessmentStatusResponse(
            completed=True,
            best_score=best_score,
            session_id=(best_session_id or str(sessions[0].id)),
        )


@router.post(
    "/modules/{module_id}/module-assessment/mentor-chat",
    response_model=ModuleAssessmentMentorChatResponse,
)
async def hatch_module_assessment_mentor_chat(
    module_id: UUID,
    payload: ModuleAssessmentMentorChatRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Transcript-grounded AI mentor debrief (empty question) or follow-up Q&A after a module assessment call."""
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    if not api_key:
        raise HTTPException(status_code=503, detail="AI mentor is not configured")

    sid = payload.session_id
    user_uuid = auth.user_id
    mid = str(module_id)

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)

        session = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if session.user_id != user_uuid:
            raise HTTPException(status_code=403, detail="Not authorized")

        meta = dict(session.session_metadata or {})
        if meta.get("mode") != "hatch_module_assessment":
            raise HTTPException(status_code=400, detail="Not a module assessment session")
        if str(meta.get("module_id") or "") != mid:
            raise HTTPException(status_code=400, detail="Session does not belong to this module")

        assessment_block = (
            db.query(HatchModuleContentBlock)
            .filter(
                HatchModuleContentBlock.module_id == module_id,
                HatchModuleContentBlock.block_type == "module_assessment",
            )
            .order_by(HatchModuleContentBlock.order_index.asc())
            .first()
        )
        pl: dict = {}
        if assessment_block and isinstance(assessment_block.content, dict):
            pl = dict(assessment_block.content)

        scenario_title = (
            str(meta.get("scenario_title") or "").strip()
            or str(pl.get("scenarioTitle") or "").strip()
            or f"Voice assessment — {module.title}"
        )
        prospect_name = (
            str(meta.get("prospect_name") or "").strip()
            or str(pl.get("prospectName") or "").strip()
            or "Prospect"
        )
        # Mentors only (not LiveKit identity), but labels the AI as Prospect — keep sanitized.
        # Empty/missing role falls back so debrief never renders "Prospect: {name} ()".
        prospect_role = (
            sanitize_prospect_role(str(meta.get("prospect_role") or pl.get("prospectRole") or ""))
            or DEFAULT_PROSPECT_ROLE
        )

        profile = data.get_profile(str(auth.user_id))
        org_id = profile.organization_id if profile else None
        module_title_str = str(module.title or "").strip() or "Module"

    # Hang-up navigates to the report before the voice worker finishes POSTing
    # the transcript — wait briefly so the mentor isn't grounded on an empty call.
    transcript_text = "(Transcript not available yet — the call may have just ended.)"
    for attempt in range(10):
        with get_db_session() as db:
            rows = (
                db.query(SessionTranscript)
                .filter(SessionTranscript.session_id == sid)
                .order_by(SessionTranscript.timestamp.asc())
                .all()
            )
            if rows:
                transcript_text = format_voice_transcript(rows)
                break
        if attempt < 9:
            await asyncio.sleep(0.5)

    company_context = build_company_context(org_id) if org_id else ""

    overall_score: Optional[int] = None
    opening = not (payload.question or "").strip()
    score_attempts = 12 if opening else 1
    for attempt in range(score_attempts):
        with get_db_session() as db:
            overall_score = resolve_session_overall_score(db, sid)
        if overall_score is not None:
            break
        if attempt < score_attempts - 1:
            await asyncio.sleep(0.6)

    answer = await run_module_assessment_mentor_turn(
        api_key=api_key,
        company_context=company_context,
        module_title=module_title_str,
        scenario_title=scenario_title,
        prospect_name=prospect_name,
        prospect_role=prospect_role,
        transcript_text=transcript_text,
        question=payload.question,
        overall_score=overall_score,
    )
    return ModuleAssessmentMentorChatResponse(answer=answer, overall_score=overall_score)


@router.post(
    "/modules/{module_id}/read-block/tutor-chat",
    response_model=ReadBlockTutorChatResponse,
)
async def hatch_read_block_tutor_chat(
    module_id: UUID,
    payload: ReadBlockTutorChatRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """In-lesson Tutor Q&A grounded in one content block (read or practice)."""
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    if not api_key:
        raise HTTPException(status_code=503, detail="AI tutor is not configured")

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)

        block = data.get_content_block_by_id(payload.block_id)
        if not block:
            raise HTTPException(status_code=404, detail="Content block not found")
        if block.module_id != module_id:
            raise HTTPException(status_code=400, detail="Block does not belong to this module")

        block_title, block_text = flatten_read_block_content(
            block_type=str(block.block_type or ""),
            block_title=block.title,
            content=block.content,
        )
        page_title = (payload.screen_title or "").strip()
        page_text = (payload.screen_text or "").strip()
        if page_title:
            block_title = page_title
        if page_text:
            block_text = page_text
        block_content = None if page_text else block.content
        # Same-module blocks only (narrow generation input — not full course).
        module_blocks = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .order_by(HatchModuleContentBlock.order_index.asc())
            .all()
        )
        module_digest = build_module_content_digest(module_blocks)
        profile = data.get_profile(str(auth.user_id))
        org_id = profile.organization_id if profile else None
        module_title_str = str(module.title or "").strip() or "Module"

    company_context = build_company_context(org_id) if org_id else ""
    recent_lines = [
        str(ln).strip() for ln in (payload.recent_coach_lines or []) if str(ln).strip()
    ][:8]
    prior_chat: list[dict] = []
    for turn in payload.prior_chat or []:
        if not isinstance(turn, dict):
            continue
        role = str(turn.get("role") or "").strip().lower()
        text = str(turn.get("text") or "").strip()
        if role not in ("user", "tutor", "learner", "assistant") or not text:
            continue
        prior_chat.append(
            {"role": "user" if role in ("user", "learner") else "tutor", "text": text[:500]}
        )
        if len(prior_chat) >= 12:
            break
    result = await run_read_block_tutor_turn(
        api_key=api_key,
        company_context=company_context,
        module_title=module_title_str,
        block_title=block_title,
        block_text=block_text,
        question=payload.question,
        block_id=str(payload.block_id),
        recent_coach_lines=recent_lines,
        prior_chat=prior_chat,
        content=block_content,
        module_content_digest=module_digest,
    )
    return ReadBlockTutorChatResponse(
        answer=result.answer,
        answer_source=result.answer_source,
        request_type=result.request_type,
        coverage=result.coverage,
    )


@router.post(
    "/modules/{module_id}/quiz/explain",
    response_model=QuizExplainResponse,
)
async def hatch_quiz_explain(
    module_id: UUID,
    payload: QuizExplainRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Trainer why-correct / why-wrong for the option just picked on this quiz."""
    from app.features.hatch_learning.quiz_explain import explain_quiz_choice

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)
        module_title_str = str(module.title or "").strip() or "Module"
        options = [str(o).strip() for o in payload.options if str(o).strip()]
        if len(options) < 2:
            raise HTTPException(status_code=400, detail="Quiz needs at least two options")
        if payload.correct_index >= len(options) or payload.chosen_index >= len(options):
            raise HTTPException(status_code=400, detail="Answer index is out of range")
        enrollment = data.get_active_enrollment_for_course(str(auth.user_id), module.course_id)
        if enrollment:
            progress = data.get_module_progress(enrollment.id, module_id)
            if not progress:
                progress = data.create_module_progress(enrollment.id, module_id)
            HatchLearningService().record_in_lesson_quiz_choice(
                progress,
                question=payload.question,
                correct=payload.chosen_index == payload.correct_index,
            )
            db.flush()

    feedback = await explain_quiz_choice(
        question=payload.question,
        options=options,
        correct_index=payload.correct_index,
        chosen_index=payload.chosen_index,
        module_title=module_title_str,
    )
    return QuizExplainResponse(
        feedback=feedback,
        correct=payload.chosen_index == payload.correct_index,
    )


@router.post("/modules/{module_id}/quiz/session-score")
def hatch_quiz_session_score(
    module_id: UUID,
    payload: QuizSessionScoreRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Save the in-lesson quiz percent so Course Analytics can show it."""
    from uuid import UUID as _UUID

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)
        enrollment = data.get_active_enrollment_for_course(str(auth.user_id), module.course_id)
        if not enrollment:
            raise HTTPException(status_code=400, detail="No enrollment")
        progress = data.get_module_progress(enrollment.id, module_id)
        if not progress:
            progress = data.create_module_progress(enrollment.id, module_id)
        block_uuid = None
        raw_block = (payload.block_id or "").strip()
        if raw_block:
            try:
                block_uuid = _UUID(raw_block)
            except ValueError:
                block_uuid = None
        HatchLearningService().record_quiz_session_score(
            progress, payload.score, block_id=block_uuid
        )
        db.flush()
    return {"ok": True, "score": int(round(payload.score))}


@router.post(
    "/modules/{module_id}/practice/react",
    response_model=PracticeReactResponse,
)
async def hatch_practice_react(
    module_id: UUID,
    payload: PracticeReactRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """Trainer reaction for this wrong/correct attempt on a practice screen."""
    from app.features.hatch_learning.practice_react import react_to_practice

    with get_db_session() as db:
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course:
            raise HTTPException(status_code=404, detail="Module not found")
        _resolve_module_learning_access(data, auth, module, course)
        module_title_str = str(module.title or "").strip() or "Module"

    result = await react_to_practice(
        outcome=payload.outcome,
        attempt=payload.attempt,
        block_id=payload.block_id,
        block_type=payload.block_type,
        title=payload.title,
        instruction=payload.instruction,
        choice=payload.choice,
        payload=payload.payload if isinstance(payload.payload, dict) else {},
        module_title=module_title_str,
    )
    outcome = "correct" if payload.outcome.strip().lower() in ("correct", "done") else "wrong"
    return PracticeReactResponse(
        reaction=result["reaction"],
        guide=result["guide"],
        outcome=outcome,
    )


# --- Graduation ---


@router.post("/graduate", response_model=GraduateResponse)
def graduate(
    user=Depends(get_current_user),
    enrollment_id: Optional[UUID] = Query(None),
    course_id: Optional[UUID] = Query(None),
):
    """Graduate from a specific Hatch course enrollment (multi-course safe)."""
    service = HatchLearningService()
    try:
        result = service.graduate(str(user.id), enrollment_id=enrollment_id, course_id=course_id)
    except AmbiguousEnrollmentError as e:
        _raise_if_ambiguous(e)
        raise
    if not result:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    if not result.success:
        raise HTTPException(status_code=400, detail=result.message)
    return result


# --- Arena (Module 4) ---


@router.post(
    "/modules/{module_id}/arena/start",
    response_model=ArenaStartResponse,
)
async def arena_start(module_id: UUID, user=Depends(get_current_user)):
    """Start or resume the arena. Returns first session (situation_brief + call_setup) and progress."""
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    enrollment_id = None
    with get_db_session() as db:
        data = HatchLearningData(db)
        module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        enrollment_id = enrollment.id
        if not _is_arena_module(module):
            raise HTTPException(status_code=400, detail="Module is not an arena module")
        progress = data.get_module_progress(enrollment.id, module_id)
        if not progress:
            progress = data.create_module_progress(enrollment.id, module_id)
        profile = data.get_profile(str(user.id))
        org_id = profile.organization_id if profile else None
        if not org_id:
            raise HTTPException(status_code=400, detail="User has no organization")
    company_context = build_company_context(org_id)
    orchestrator = ArenaOrchestrator(api_key=api_key, company_context=company_context)

    with get_db_session() as db:
        data = HatchLearningData(db)
        progress = data.get_module_progress(enrollment_id, module_id)
        existing = (progress.arena_state or {}) if progress else {}
        state_dict = dict(existing) if isinstance(existing, dict) else {}

    if state_dict and state_dict.get("status") == "active" and state_dict.get("session_history"):
        state = ArenaState(**merge_arena_state_dict(state_dict))
        progress_data = orchestrator.get_progress(state)
        session = await orchestrator._generate_session(state)
        prospect_preview = {
            "name": state.prospect.get("name", ""),
            "role": state.prospect.get("role", ""),
            "company": state.prospect.get("company", ""),
            "headline": state.prospect.get("headline", ""),
        }
        return ArenaStartResponse(
            session=session,
            prospect_preview=prospect_preview,
            progress=progress_data,
        )

    state, session_payloads = await orchestrator.start_arena(str(module_id), str(user.id))
    with get_db_session() as db:
        data = HatchLearningData(db)
        progress = data.get_module_progress(enrollment_id, module_id)
        progress.arena_state = state.model_dump()
        progress.arena_state_version = (progress.arena_state_version or 0) + 1
        progress.status = "in_progress"
        db.flush()

    prospect_preview = {
        "name": state.prospect.get("name", ""),
        "role": state.prospect.get("role", ""),
        "company": state.prospect.get("company", ""),
        "headline": state.prospect.get("headline", ""),
    }
    progress_data = orchestrator.get_progress(state)
    return ArenaStartResponse(
        session=session_payloads,
        prospect_preview=prospect_preview,
        progress=progress_data,
    )


@router.get(
    "/modules/{module_id}/arena/session",
    response_model=ArenaSessionResponse,
)
async def arena_get_session(module_id: UUID, user=Depends(get_current_user)):
    """Get current arena session screens (situation_brief + call_setup)."""
    with get_db_session() as db:
        data = HatchLearningData(db)
        module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        if not _is_arena_module(module):
            raise HTTPException(status_code=404, detail="Module not found")
        progress = data.get_module_progress(enrollment.id, module_id)
        if not progress or not progress.arena_state:
            raise HTTPException(status_code=404, detail="No active arena. Call arena/start first.")
        state_dict = dict(progress.arena_state)
        profile = data.get_profile(str(user.id))
        org_id = profile.organization_id if profile else None
    state = ArenaState(**merge_arena_state_dict(state_dict))
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    company_context = build_company_context(org_id) if org_id else ""
    orchestrator = ArenaOrchestrator(api_key=api_key, company_context=company_context)
    last_record = state.session_history[-1] if state.session_history else None
    feedback = None
    if last_record and last_record.get("grade"):
        feedback = last_record["grade"].get("feedback_for_next_attempt", "")
    session_payloads = await orchestrator._generate_session(state, feedback)
    progress_data = orchestrator.get_progress(state)
    return ArenaSessionResponse(
        situation_brief=session_payloads.get("situation_brief", {}),
        call_setup=session_payloads.get("call_setup", {}),
        time_limit_seconds=session_payloads.get("time_limit_seconds", 300),
        stage=session_payloads.get("stage", ""),
        stage_title=session_payloads.get("stage_title", ""),
        attempt=session_payloads.get("attempt", 1),
        progress=progress_data,
    )


@router.post(
    "/modules/{module_id}/arena/call-complete",
    response_model=ArenaCallCompleteResponse,
)
async def arena_call_complete(
    module_id: UUID,
    payload: ArenaCallCompleteRequest,
    user=Depends(get_current_user),
):
    """Submit call transcript and get grade + mentor config."""
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    with get_db_session() as db:
        data = HatchLearningData(db)
        _module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        progress = data.get_module_progress(enrollment.id, module_id)
        if not progress or not progress.arena_state:
            raise HTTPException(status_code=404, detail="No active arena")
        state_dict = dict(progress.arena_state)
        profile = data.get_profile(str(user.id))
        org_id = profile.organization_id if profile else None
    state = ArenaState(**merge_arena_state_dict(state_dict))
    company_context = build_company_context(org_id) if org_id else ""
    orchestrator = ArenaOrchestrator(api_key=api_key, company_context=company_context)

    score = await orchestrator.grade_call(
        state,
        state.current_stage,
        state.current_stage_attempt,
        payload.rep_transcript,
        payload.bot_transcript,
        payload.duration_seconds,
    )
    state.stage_scores.setdefault(state.current_stage, []).append(score.model_dump())
    state.total_sessions += 1
    state.total_time_seconds += payload.duration_seconds
    record = {
        "session_number": state.total_sessions,
        "stage": state.current_stage,
        "attempt_for_stage": state.current_stage_attempt,
        "scenario_brief": {},
        "rep_transcript": payload.rep_transcript,
        "bot_transcript": payload.bot_transcript,
        "grade": score.model_dump(),
        "duration_seconds": payload.duration_seconds,
    }
    state.session_history.append(record)

    next_action = "retry"
    if score.passed:
        next_action = "advance"
    mentor_config = orchestrator.get_mentor_config(state, score, score.passed, next_action)

    with get_db_session() as db:
        data = HatchLearningData(db)
        _module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        progress = data.get_module_progress(enrollment.id, module_id)
        if progress:
            progress.arena_state = state.model_dump()
            progress.arena_state_version = (progress.arena_state_version or 0) + 1
            db.flush()

    return ArenaCallCompleteResponse(
        grade=score.model_dump(),
        mentor_config=mentor_config,
    )


@router.post(
    "/modules/{module_id}/arena/mentor-complete",
    response_model=ArenaMentorCompleteResponse,
)
async def arena_mentor_complete(
    module_id: UUID,
    payload: ArenaMentorCompleteRequest,
    user=Depends(get_current_user),
):
    """After mentor debrief: decide retry / advance / graduated / terminate."""
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    enrollment_id = None
    with get_db_session() as db:
        data = HatchLearningData(db)
        _module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        enrollment_id = enrollment.id
        progress = data.get_module_progress(enrollment_id, module_id)
        if not progress or not progress.arena_state:
            raise HTTPException(status_code=404, detail="No active arena")
        state_dict = dict(progress.arena_state)
    state = ArenaState(**merge_arena_state_dict(state_dict))
    last_record = state.session_history[-1] if state.session_history else {}
    grade_data = last_record.get("grade", {})
    passed = grade_data.get("passed", False)
    with get_db_session() as db:
        data = HatchLearningData(db)
        profile = data.get_profile(str(user.id))
        org_id = profile.organization_id if profile else None
    company_context = build_company_context(org_id) if org_id else ""
    orchestrator = ArenaOrchestrator(api_key=api_key, company_context=company_context)
    result = orchestrator.after_mentor(state, passed, payload.mentor_transcript_summary)
    state_update = result.get("state_update", {})
    for k, v in state_update.items():
        setattr(state, k, v)
    if result.get("action") == "retry" and result.get("next_session") == "generate":
        next_session = await orchestrator._generate_session(
            state,
            last_record.get("grade", {}).get("feedback_for_next_attempt"),
        )
        result = {**result, "next_session": next_session}
    else:
        result = {**result, "next_session": None}
    with get_db_session() as db:
        data = HatchLearningData(db)
        progress = data.get_module_progress(enrollment_id, module_id)
        progress.arena_state = state.model_dump()
        progress.arena_state_version = (progress.arena_state_version or 0) + 1
        if result.get("graduated"):
            progress.status = "completed"
            progress.completed_at = datetime.now(timezone.utc)
        db.flush()

    return ArenaMentorCompleteResponse(
        action=result["action"],
        next_session=result.get("next_session"),
        progress=orchestrator.get_progress(state),
        graduated=result.get("graduated", False),
    )


@router.post(
    "/modules/{module_id}/arena/mentor-chat",
    response_model=ArenaMentorChatResponse,
)
async def arena_mentor_chat(
    module_id: UUID,
    payload: ArenaMentorChatRequest,
    user=Depends(get_current_user),
):
    """Single-turn mentor chat: answer a follow-up question about the last arena call."""
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    with get_db_session() as db:
        data = HatchLearningData(db)
        _module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        progress = data.get_module_progress(enrollment.id, module_id)
        if not progress or not progress.arena_state:
            raise HTTPException(status_code=404, detail="No active arena")
        state_dict = dict(progress.arena_state)
        profile = data.get_profile(str(user.id))
        org_id = profile.organization_id if profile else None
    state = ArenaState(**merge_arena_state_dict(state_dict))
    last_record = state.session_history[-1] if state.session_history else {}
    grade_data = last_record.get("grade", {})

    company_context = build_company_context(org_id) if org_id else ""
    orchestrator = ArenaOrchestrator(api_key=api_key, company_context=company_context)
    answer = await orchestrator.mentor_chat(state, grade_data, payload.question)
    return ArenaMentorChatResponse(answer=answer)


@router.get(
    "/modules/{module_id}/arena/progress",
    response_model=ArenaProgressResponse,
)
def arena_progress(module_id: UUID, user=Depends(get_current_user)):
    """Get arena progress (stages, scores, current position)."""
    with get_db_session() as db:
        data = HatchLearningData(db)
        _module, enrollment = _require_enrollment_for_module(data, str(user.id), module_id)
        progress = data.get_module_progress(enrollment.id, module_id)
        if not progress or not progress.arena_state:
            raise HTTPException(status_code=404, detail="No active arena. Call arena/start first.")
        state_dict = dict(progress.arena_state)
    state = ArenaState(**merge_arena_state_dict(state_dict))
    api_key = getattr(settings, "OPENAI_API_KEY", None) or ""
    with get_db_session() as db:
        data = HatchLearningData(db)
        profile = data.get_profile(str(user.id))
    company_context = build_company_context(profile.organization_id) if profile else ""
    orchestrator = ArenaOrchestrator(api_key=api_key, company_context=company_context)
    progress_data = orchestrator.get_progress(state)
    return ArenaProgressResponse(
        stages=progress_data["stages"],
        total_sessions=progress_data["total_sessions"],
        graduated=progress_data["graduated"],
        prospect=progress_data.get("prospect"),
        current_stage=progress_data.get("current_stage"),
        current_stage_attempt=progress_data.get("current_stage_attempt"),
    )


# --- Dev Reset ---


@router.post("/dev/reset", response_model=DevResetResponse)
def reset_hatch_progress(user=Depends(get_current_user)):
    """DEV ONLY: Reset all Hatch progress for testing."""
    service = HatchLearningService()
    success = service.reset_hatch_progress(str(user.id))
    if not success:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return DevResetResponse(success=True, message="Hatch progress reset successfully")


# --- Sandbox /mockcourse spoken coach scripts (isolated; no course/module IDs) ---


@router.post(
    "/sandbox/spoken-script",
    response_model=SandboxSpokenScriptResponse,
)
async def hatch_sandbox_spoken_script(
    payload: SandboxSpokenScriptRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Generate a short spoken coach script for a /mockcourse sandbox lesson section.

    Does not read or write any real hatch course/module content.
    Auth is required so the OpenAI key is not publicly exposed.
    """
    _ = auth  # auth gate only
    try:
        beats = await generate_sandbox_spoken_script(
            heading=payload.heading,
            body=payload.body,
            items=payload.items or None,
            lesson_title=payload.lesson_title or None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("sandbox spoken-script generation failed")
        raise HTTPException(
            status_code=502,
            detail=f"Spoken script generation failed: {exc}",
        ) from exc
    return SandboxSpokenScriptResponse(
        beats=beats,
        spokenScript=beats_to_spoken_script(beats),
        cache_key=payload.cache_key or "",
    )


# Natural teacher pace (OpenAI allows 0.25–4.0; 1.0 is default).
# Moderate: slower than 1.0, faster than the 0.80 regression.
_COACH_TTS_SPEED = 0.91


async def _openai_tts_mp3(text: str, *, log_label: str) -> Response:
    """Shared OpenAI TTS → audio/mpeg helper for sandbox + learn coach beats."""
    import asyncio
    import hashlib
    import time

    cleaned = (text or "").strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="text is required")

    t0 = time.perf_counter()
    # Include speed so pace tweaks don't serve stale faster/slower audio.
    cache_key = hashlib.sha256(f"v3|{_COACH_TTS_SPEED}|{cleaned}".encode("utf-8")).hexdigest()
    cached = _TTS_MP3_CACHE.get(cache_key)
    if cached is not None:
        logger.info(
            "[coach-tts] %s cache_hit chars=%s bytes=%s ms=%.0f",
            log_label,
            len(cleaned),
            len(cached),
            (time.perf_counter() - t0) * 1000,
        )
        return Response(
            content=cached,
            media_type="audio/mpeg",
            headers={"X-TTS-Cache": "hit", "Cache-Control": "private, max-age=3600"},
        )

    api_key = (getattr(settings, "OPENAI_API_KEY", None) or "").strip()
    if not api_key or api_key in ("your_openai_key_here",):
        raise HTTPException(status_code=503, detail="OPENAI_API_KEY not configured")

    # OpenAI occasionally returns transient 500s on /v1/audio/speech.
    max_attempts = 3
    last_status = 0
    last_body = ""

    try:
        import httpx

        logger.info(
            "[coach-tts] %s openai_start chars=%s preview=%s",
            log_label,
            len(cleaned),
            cleaned[:48].replace("\n", " "),
        )
        async with httpx.AsyncClient(timeout=45.0) as client:
            for attempt in range(1, max_attempts + 1):
                resp = await client.post(
                    "https://api.openai.com/v1/audio/speech",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        # tts-1 is the low-latency model (tts-1-hd is slower / prettier).
                        "model": "tts-1",
                        "voice": "nova",
                        "input": cleaned,
                        "response_format": "mp3",
                        "speed": _COACH_TTS_SPEED,
                    },
                )
                if resp.status_code < 400:
                    audio = resp.content
                    _tts_cache_put(cache_key, audio)
                    logger.info(
                        "[coach-tts] %s openai_ok chars=%s bytes=%s ms=%.0f attempt=%s",
                        log_label,
                        len(cleaned),
                        len(audio),
                        (time.perf_counter() - t0) * 1000,
                        attempt,
                    )
                    return Response(
                        content=audio,
                        media_type="audio/mpeg",
                        headers={
                            "X-TTS-Cache": "miss",
                            "Cache-Control": "private, max-age=3600",
                        },
                    )

                last_status = resp.status_code
                last_body = resp.text[:300]
                transient = resp.status_code in (408, 429, 500, 502, 503, 504)
                logger.warning(
                    "[coach-tts] %s openai_error status=%s attempt=%s/%s transient=%s body=%s",
                    log_label,
                    resp.status_code,
                    attempt,
                    max_attempts,
                    transient,
                    last_body,
                )
                if not transient or attempt >= max_attempts:
                    break
                await asyncio.sleep(0.35 * attempt)

        logger.error(
            "%s tts openai error status=%s body=%s",
            log_label,
            last_status,
            last_body,
        )
        raise HTTPException(
            status_code=502,
            detail=f"OpenAI TTS failed ({last_status})",
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("%s tts failed", log_label)
        raise HTTPException(status_code=502, detail=f"TTS failed: {exc}") from exc


_TTS_MP3_CACHE: dict[str, bytes] = {}
_TTS_MP3_CACHE_ORDER: list[str] = []
_TTS_MP3_CACHE_MAX = 200


def _tts_cache_put(key: str, audio: bytes) -> None:
    if key in _TTS_MP3_CACHE:
        return
    _TTS_MP3_CACHE[key] = audio
    _TTS_MP3_CACHE_ORDER.append(key)
    while len(_TTS_MP3_CACHE_ORDER) > _TTS_MP3_CACHE_MAX:
        old = _TTS_MP3_CACHE_ORDER.pop(0)
        _TTS_MP3_CACHE.pop(old, None)


@router.post("/tts")
async def hatch_learn_tts(
    payload: LearnTtsRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Production TTS for coach spoken beats on newly generated read blocks.

    Returns audio/mpeg from OpenAI. Prefer this over browser speechSynthesis.
    """
    _ = auth
    return await _openai_tts_mp3(payload.text, log_label="learn")


@router.post("/sandbox/tts")
async def hatch_sandbox_tts(
    payload: SandboxTtsRequest,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Sandbox-only TTS for /mockcourse coach beats.

    Returns audio/mpeg from OpenAI. Used because Chrome speechSynthesis is
    unreliable (speaking=true with no onstart / no audible output on many Macs).
    """
    _ = auth
    return await _openai_tts_mp3(payload.text, log_label="sandbox")
