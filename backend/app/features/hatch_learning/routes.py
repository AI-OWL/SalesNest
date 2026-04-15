"""
Hatch Learning Routes - Rep-facing endpoints for the Hatch learning flow
"""

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.config import settings
from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.features.auth.routes import get_token
from app.features.hatch_courses.context_builder import build_company_context
from app.features.training.dto import TrainingSessionCreate
from app.features.training.engine import TrainingEngine

from .arena_engine import ArenaOrchestrator, ArenaState, StageScore, merge_arena_state_dict
from .capstone import DEFAULT_CAPSTONE_PASS_SCORE, build_curriculum_digest_from_modules
from .data import HatchLearningData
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
    EnrollmentResponse,
    GraduateResponse,
    InlineQuizSubmitRequest,
    ModuleCompleteResponse,
    ModuleDetailResponse,
    ModulePracticeCompleteRequest,
    ModulePracticeCompleteResponse,
    ProgressOverviewResponse,
    QuizResultResponse,
)
from .service import HatchLearningService

logger = logging.getLogger(__name__)

router = APIRouter()


def _is_arena_module(module) -> bool:
    if getattr(module, "archetype", None) == "arena":
        return True
    bf = getattr(module, "block_flow", None) or []
    return isinstance(bf, list) and len(bf) > 0 and bf[0] == "arena_intro"


# --- Enrollment ---


@router.get("/enrollment", response_model=EnrollmentResponse)
async def get_enrollment(user=Depends(get_current_user)):
    """Get the current user's active Hatch enrollment with course overview."""
    service = HatchLearningService()
    result = service.get_enrollment(str(user.id))
    if not result:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return result


# --- Module ---


@router.get("/modules/{module_id}", response_model=ModuleDetailResponse)
async def get_module(module_id: UUID, user=Depends(get_current_user)):
    """Get module detail with content blocks and progress."""
    service = HatchLearningService()
    result = service.get_module_detail(str(user.id), module_id)
    if not result:
        raise HTTPException(status_code=404, detail="Module not found")
    return result


@router.post("/modules/{module_id}/start", response_model=ModuleDetailResponse)
async def start_module(module_id: UUID, user=Depends(get_current_user)):
    """Start a module, creating progress record if needed."""
    service = HatchLearningService()
    result = service.start_module(str(user.id), module_id)
    if not result:
        raise HTTPException(status_code=404, detail="Module not found or no enrollment")
    return result


# --- Block Completion ---


@router.post("/blocks/{block_id}/complete", response_model=BlockCompleteResponse)
async def complete_block(block_id: UUID, user=Depends(get_current_user)):
    """Mark a content block as completed (reading, etc.)."""
    service = HatchLearningService()
    result = service.complete_block(str(user.id), block_id)
    if not result:
        raise HTTPException(status_code=404, detail="Block not found or no enrollment")
    return result


# --- Inline Quiz ---


@router.post(
    "/modules/{module_id}/inline-quiz/{block_id}/submit",
    response_model=QuizResultResponse,
)
async def submit_inline_quiz(
    module_id: UUID,
    block_id: UUID,
    payload: InlineQuizSubmitRequest,
    user=Depends(get_current_user),
):
    """Submit answers for an inline quiz block."""
    service = HatchLearningService()
    result = service.submit_inline_quiz(str(user.id), module_id, block_id, payload.answers)
    if not result:
        raise HTTPException(status_code=404, detail="Quiz block not found or no enrollment")
    return result


# --- Assessment Quiz ---


@router.post(
    "/modules/{module_id}/quiz/submit",
    response_model=QuizResultResponse,
)
async def submit_assessment_quiz(
    module_id: UUID,
    payload: AssessmentQuizSubmitRequest,
    user=Depends(get_current_user),
):
    """Submit answers for the module assessment quiz."""
    service = HatchLearningService()
    result = service.submit_assessment_quiz(str(user.id), module_id, payload.answers)
    if not result:
        raise HTTPException(status_code=404, detail="Assessment not found or no enrollment")
    return result


# --- Milestone Call ---


@router.post(
    "/modules/{module_id}/milestone-call/start",
    response_model=CallStartResponse,
)
async def start_milestone_call(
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
async def complete_milestone_call(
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
async def start_inline_call(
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
async def complete_inline_call(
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
async def start_module_practice_route(module_id: UUID, user=Depends(get_current_user)):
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
async def complete_module_practice(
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
async def complete_module(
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
        raise
    if not result:
        raise HTTPException(status_code=404, detail="Module not found or no enrollment")
    return result


# --- Progress ---


@router.get("/progress", response_model=ProgressOverviewResponse)
async def get_progress(user=Depends(get_current_user)):
    """Get overall learning progress."""
    service = HatchLearningService()
    result = service.get_progress(str(user.id))
    if not result:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return result


# --- Capstone (final voice exam; curriculum-informed customer roleplay) ---


def _capstone_eligibility_payload(user_id: str) -> Optional[CapstoneEligibilityResponse]:
    with get_db_session() as db:
        data = HatchLearningData(db)
        enrollment = data.get_active_enrollment(user_id)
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
async def capstone_eligibility(user=Depends(get_current_user)):
    payload = _capstone_eligibility_payload(str(user.id))
    if not payload:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return payload


@router.post("/capstone/voice-session", response_model=CapstoneVoiceSessionResponse)
async def capstone_start_voice_session(
    user=Depends(get_current_user),
    token: str = Depends(get_token),
):
    check = _capstone_eligibility_payload(str(user.id))
    if not check:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    if not check.eligible:
        raise HTTPException(
            status_code=400, detail=check.reason or "Not eligible for certification call"
        )

    with get_db_session() as db:
        data = HatchLearningData(db)
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
        modules = data.get_course_modules(enrollment.course_id)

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


# --- Graduation ---


@router.post("/graduate", response_model=GraduateResponse)
async def graduate(user=Depends(get_current_user)):
    """Graduate from the Hatch program."""
    service = HatchLearningService()
    result = service.graduate(str(user.id))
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
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
        enrollment_id = enrollment.id
        module = data.get_module_by_id(module_id)
        if not module or module.course_id != enrollment.course_id:
            raise HTTPException(status_code=404, detail="Module not found")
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
        # Resume existing arena: generate a fresh scenario for the current stage/attempt
        # using the same difficulty level. No extra feedback context on first resume.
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
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
        module = data.get_module_by_id(module_id)
        if not module or not _is_arena_module(module):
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
    weaknesses = None
    feedback = None
    if last_record and last_record.get("grade"):
        g = last_record["grade"]
        weaknesses = g.get("weaknesses", [])
        feedback = g.get("feedback_for_next_attempt", "")
    # Generate next session, including coach feedback so scenario stays contextually aware.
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
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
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
        enrollment = data.get_active_enrollment(str(user.id))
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
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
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
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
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
async def arena_progress(module_id: UUID, user=Depends(get_current_user)):
    """Get arena progress (stages, scores, current position)."""
    with get_db_session() as db:
        data = HatchLearningData(db)
        enrollment = data.get_active_enrollment(str(user.id))
        if not enrollment:
            raise HTTPException(status_code=404, detail="No active enrollment found")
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
async def reset_hatch_progress(user=Depends(get_current_user)):
    """DEV ONLY: Reset all Hatch progress for testing."""
    service = HatchLearningService()
    success = service.reset_hatch_progress(str(user.id))
    if not success:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return DevResetResponse(success=True, message="Hatch progress reset successfully")
