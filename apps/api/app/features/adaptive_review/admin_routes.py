"""Admin APIs for adaptive review content."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.features.auth import AuthContext, require_admin

from .admin_service import AdaptiveReviewAdminService

router = APIRouter()


class QuestionPatch(BaseModel):
    review_status: Optional[str] = None
    prompt: Optional[str] = None
    payload: Optional[dict[str, Any]] = None
    explanation: Optional[str] = None


def _oid(auth: AuthContext) -> str:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    return str(auth.org_id)


@router.post("/lessons/{lesson_id}/extract-items")
def extract_items(lesson_id: UUID, auth: AuthContext = Depends(require_admin())):
    try:
        return AdaptiveReviewAdminService().extract_from_lesson(
            _oid(auth), str(auth.user_id), lesson_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.post("/items/{item_id}/generate-questions")
def generate_questions(item_id: UUID, auth: AuthContext = Depends(require_admin())):
    try:
        return AdaptiveReviewAdminService().generate_questions(
            _oid(auth), str(auth.user_id), item_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.get("/questions")
def list_questions(
    review_status: Optional[str] = Query(default="pending"),
    limit: int = Query(default=50, ge=1, le=200),
    auth: AuthContext = Depends(require_admin()),
):
    return AdaptiveReviewAdminService().list_questions(
        _oid(auth), review_status=review_status, limit=limit
    )


@router.patch("/questions/{question_id}")
def patch_question(
    question_id: UUID,
    payload: QuestionPatch,
    auth: AuthContext = Depends(require_admin()),
):
    try:
        return AdaptiveReviewAdminService().patch_question(
            _oid(auth),
            question_id,
            review_status=payload.review_status,
            prompt=payload.prompt,
            payload=payload.payload,
            explanation=payload.explanation,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/analytics/questions")
def analytics_questions(
    limit: int = Query(default=100, ge=1, le=500),
    auth: AuthContext = Depends(require_admin()),
):
    return AdaptiveReviewAdminService().question_analytics(_oid(auth), limit=limit)
