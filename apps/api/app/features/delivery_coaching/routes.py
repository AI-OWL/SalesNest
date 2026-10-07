"""Delivery coaching routes. Skill flags and wording stay in the service."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context

from .schemas import HelpfulBody, HelpfulResponse, NotMeResponse
from .service import DeliveryCoachingService

router = APIRouter()


@router.get("/sessions/{session_id}")
def session_coaching(
    session_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return DeliveryCoachingService(db).session_view(auth, session_id)


@router.get("/reps/{rep_id}")
def rep_skill_flags(
    rep_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return DeliveryCoachingService(db).rep_skill_view(auth, rep_id)


@router.get("/team")
def team_coaching(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return DeliveryCoachingService(db).team_view(auth)


@router.post("/sessions/{session_id}/helpful", response_model=HelpfulResponse)
def mark_helpful(
    session_id: UUID,
    body: HelpfulBody,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return DeliveryCoachingService(db).mark_helpful(auth, session_id, body.helpful)


@router.post("/me/not-me", response_model=NotMeResponse)
def mark_not_me(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return DeliveryCoachingService(db).mark_not_me(auth)
