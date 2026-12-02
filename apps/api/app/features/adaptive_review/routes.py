"""Practice Hub + session APIs for Adaptive Review."""

from __future__ import annotations

import logging
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_org

from .schemas import (
    AnswerIn,
    AnswerOut,
    ConceptProgressOut,
    CourseRetentionOut,
    ExplainOut,
    LoginEventOut,
    MistakeItemOut,
    PracticeHubOut,
    PrerequisiteGapOut,
    SessionCompleteOut,
    SessionCreate,
    SessionOut,
)
from .service import AdaptiveReviewService

logger = logging.getLogger(__name__)

router = APIRouter()


def _uid(auth: AuthContext) -> str:
    return str(auth.user_id)


def _oid(auth: AuthContext) -> str:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    return str(auth.org_id)


@router.get("/hub", response_model=PracticeHubOut)
def practice_hub(auth: AuthContext = Depends(require_org())):
    return AdaptiveReviewService().hub(_oid(auth), _uid(auth))


@router.post("/sessions", response_model=SessionOut)
def create_session(payload: SessionCreate, auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().create_session(_oid(auth), _uid(auth), payload)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/sessions/{session_id}/answers", response_model=AnswerOut)
def submit_answer(
    session_id: UUID,
    payload: AnswerIn,
    auth: AuthContext = Depends(require_org()),
):
    try:
        return AdaptiveReviewService().submit_answer(
            _oid(auth), _uid(auth), session_id, payload
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        msg = str(e)
        code = 404 if "not found" in msg.lower() else 400
        raise HTTPException(status_code=code, detail=msg) from e


@router.post("/sessions/{session_id}/complete", response_model=SessionCompleteOut)
def complete_session(session_id: UUID, auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().complete_session(_oid(auth), _uid(auth), session_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.post("/questions/{question_id}/explain", response_model=ExplainOut)
def explain_more(question_id: UUID, auth: AuthContext = Depends(require_org())):
    from app.core.database import get_db_session
    from app.models.adaptive_review import ArKnowledgeItem, ArQuestion

    with get_db_session() as db:
        q = db.get(ArQuestion, question_id)
        if not q:
            raise HTTPException(status_code=404, detail="Question not found")
        item = db.get(ArKnowledgeItem, q.item_id)
        source = item.source_text if item else ""
        stored = q.explanation or ""

    try:
        from .llm.client import remediate_explanation

        rem = remediate_explanation(
            source_text=source or stored,
            user_id=str(auth.user_id),
            org_id=str(auth.org_id) if auth.org_id else None,
        )
        if rem and not rem.insufficient_context:
            return ExplainOut(
                explanation=rem.explanation[:500],
                example=rem.example,
                cached=False,
            )
    except Exception:
        logger.exception("remediation failed")

    text = stored or "Re-read the source lesson and try again with a different angle."
    return ExplainOut(explanation=text[:500], example=None, cached=True)


@router.get("/mistakes", response_model=List[MistakeItemOut])
def list_mistakes(auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().list_mistakes(_oid(auth), _uid(auth))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.get("/progress/concepts", response_model=ConceptProgressOut)
def concept_progress(auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().concept_progress(_oid(auth), _uid(auth))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.get("/progress/courses/{course_id}/retention", response_model=CourseRetentionOut)
def course_retention(course_id: UUID, auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().course_retention(_oid(auth), _uid(auth), course_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.get("/courses/{course_id}/prerequisite-check", response_model=PrerequisiteGapOut)
def prerequisite_check(course_id: UUID, auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().prerequisite_check(_oid(auth), _uid(auth), course_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.post("/courses/{course_id}/mastery-test", response_model=SessionOut)
def mastery_test(course_id: UUID, auth: AuthContext = Depends(require_org())):
    try:
        return AdaptiveReviewService().create_session(
            _oid(auth),
            _uid(auth),
            SessionCreate(kind="mastery_test", course_id=course_id),
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/events/login", response_model=LoginEventOut)
def login_event(auth: AuthContext = Depends(require_org())):
    return AdaptiveReviewService().login_event(_oid(auth), _uid(auth))
