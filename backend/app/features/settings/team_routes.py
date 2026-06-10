"""
Team roster settings — list/update/remove organization members.
"""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.features.auth import AuthContext, UserRole, get_auth_context, require_minimum_role_ctx
from app.features.invitations.service import (
    normalize_invite_role,
    sync_pending_invites_for_joined_members,
)
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/team", tags=["Settings — Team"])


class TeamMemberResponse(BaseModel):
    id: str
    full_name: str
    email: str
    role: str
    status: str
    joined_at: Optional[str] = None
    is_current_user: bool


class TeamMembersListResponse(BaseModel):
    members: list[TeamMemberResponse]


class UpdateMemberRoleBody(BaseModel):
    role: str = Field(..., min_length=1, max_length=32)


def _display_role(role: Optional[str]) -> str:
    normalized = normalize_invite_role(role)
    return "rep" if normalized == "salesrep" else normalized


def _resolve_profile_email(db: Session, profile: Profile) -> str:
    email = (profile.email or "").strip()
    if email:
        return email
    if settings.DB_MODE != "supabase":
        return ""
    try:
        row = db.execute(
            text("SELECT email FROM auth.users WHERE id = CAST(:uid AS uuid) LIMIT 1"),
            {"uid": str(profile.id)},
        ).fetchone()
        if row and row[0]:
            return str(row[0]).strip()
    except Exception as exc:
        logger.debug("auth.users email lookup failed for %s: %s", profile.id, exc)
    return ""


def _member_status(profile: Profile) -> str:
    return "active"


def _serialize_member(profile: Profile, email: str, viewer_id: UUID) -> TeamMemberResponse:
    joined = profile.created_at.isoformat() if profile.created_at else None
    return TeamMemberResponse(
        id=str(profile.id),
        full_name=(profile.full_name or "").strip() or email.split("@")[0] or "Team member",
        email=email,
        role=_display_role(profile.role),
        status=_member_status(profile),
        joined_at=joined,
        is_current_user=str(profile.id) == str(viewer_id),
    )


def _can_manage_target(actor: AuthContext, target: Profile) -> None:
    if str(target.id) == str(actor.user_id):
        raise HTTPException(status_code=400, detail="You cannot modify your own membership here")
    if (target.role or "").lower() in ("owner", "superadmin"):
        raise HTTPException(status_code=403, detail="Cannot modify the workspace owner")
    if actor.role == "manager" and normalize_invite_role(target.role) != "salesrep":
        raise HTTPException(status_code=403, detail="Managers can only manage sales reps")


def _assert_same_org(auth: AuthContext, target: Profile) -> None:
    if not auth.org_id or target.organization_id != auth.org_id:
        raise HTTPException(status_code=404, detail="Team member not found")


@router.get("/members", response_model=TeamMembersListResponse)
async def list_team_members(
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.MANAGER)),
    db: Session = Depends(get_db),
):
    """List active profiles in the caller's organization."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    updated = sync_pending_invites_for_joined_members(db, auth.org_id)
    if updated:
        db.commit()

    profiles = (
        db.query(Profile)
        .filter(Profile.organization_id == auth.org_id)
        .order_by(Profile.created_at.asc())
        .all()
    )

    members: list[TeamMemberResponse] = []
    for profile in profiles:
        email = _resolve_profile_email(db, profile)
        members.append(_serialize_member(profile, email, auth.user_id))

    return TeamMembersListResponse(members=members)


@router.patch("/members/{member_id}/role", response_model=TeamMemberResponse)
async def update_team_member_role(
    member_id: UUID,
    body: UpdateMemberRoleBody,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.MANAGER)),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    new_role = normalize_invite_role(body.role)
    if auth.role == "manager" and new_role != "salesrep":
        raise HTTPException(status_code=403, detail="Managers can only assign the rep role")
    if new_role == "owner" and auth.role != "owner":
        raise HTTPException(
            status_code=403, detail="Only the workspace owner can assign the owner role"
        )

    target = db.query(Profile).filter(Profile.id == member_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Team member not found")
    _assert_same_org(auth, target)
    _can_manage_target(auth, target)

    target.role = new_role
    db.commit()
    db.refresh(target)

    email = _resolve_profile_email(db, target)
    return _serialize_member(target, email, auth.user_id)


@router.delete("/members/{member_id}")
async def remove_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.MANAGER)),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    target = db.query(Profile).filter(Profile.id == member_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Team member not found")
    _assert_same_org(auth, target)
    _can_manage_target(auth, target)

    target.organization_id = None
    db.commit()
    return {"success": True, "message": "Team member removed from workspace"}
