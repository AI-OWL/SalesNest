"""
Hatch Learning Routes - Rep-facing endpoints for the Hatch learning flow
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth.dependencies import get_current_user

from .schemas import (
    AssessmentQuizSubmitRequest,
    BlockCompleteResponse,
    CallCompleteRequest,
    CallCompleteResponse,
    CallStartResponse,
    DevResetResponse,
    EnrollmentResponse,
    GraduateResponse,
    InlineQuizSubmitRequest,
    ModuleCompleteResponse,
    ModuleDetailResponse,
    ProgressOverviewResponse,
    QuizResultResponse,
)
from .service import HatchLearningService

logger = logging.getLogger(__name__)

router = APIRouter()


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
    result = service.submit_inline_quiz(
        str(user.id), module_id, block_id, payload.answers
    )
    if not result:
        raise HTTPException(
            status_code=404, detail="Quiz block not found or no enrollment"
        )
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
        raise HTTPException(
            status_code=404, detail="Assessment not found or no enrollment"
        )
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
        raise HTTPException(
            status_code=404, detail="Module not found or no milestone call"
        )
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
        raise HTTPException(
            status_code=404, detail="Call block not found or no enrollment"
        )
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


# --- Module Completion ---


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
    result = service.complete_module(str(user.id), module_id)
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


# --- Dev Reset ---


@router.post("/dev/reset", response_model=DevResetResponse)
async def reset_hatch_progress(user=Depends(get_current_user)):
    """DEV ONLY: Reset all Hatch progress for testing."""
    service = HatchLearningService()
    success = service.reset_hatch_progress(str(user.id))
    if not success:
        raise HTTPException(status_code=404, detail="No active enrollment found")
    return DevResetResponse(success=True, message="Hatch progress reset successfully")
