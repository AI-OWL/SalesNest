"""
Team roster settings — list/update/remove organization members.
"""

from __future__ import annotations

import logging
from datetime import datetime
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
    reattach_accepted_invite_members,
    sync_pending_invites_for_joined_members,
)
from app.features.settings.profile_email import resolve_profile_email
from app.features.team.nudge import nudge_rep
from app.features.team.org_rep_roster import org_team_roster_clause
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
    avatar_url: Optional[str] = None


class TeamMembersListResponse(BaseModel):
    members: list[TeamMemberResponse]


class NudgeResponse(BaseModel):
    sent: bool
    nudged_at: datetime


class UpdateMemberRoleBody(BaseModel):
    role: str = Field(..., min_length=1, max_length=32)


def _display_role(role: Optional[str]) -> str:
    normalized = normalize_invite_role(role)
    return "rep" if normalized == "salesrep" else normalized


def _member_status(profile: Profile) -> str:
    return "active"


def safe_avatar_url(raw: Optional[str]) -> Optional[str]:
    """Auth metadata is user-editable, so only plain https images reach other people's browsers."""
    url = (raw or "").strip()
    return url if url.lower().startswith("https://") and len(url) <= 2048 else None


def _avatar_urls(db: Session, ids: list[UUID]) -> dict[str, Optional[str]]:
    """Profile photos live in Supabase auth metadata. Missing access just means initials."""
    if not ids or settings.DB_MODE != "supabase":
        return {}
    try:
        with db.begin_nested():
            rows = db.execute(
                text(
                    "SELECT id::text, COALESCE(NULLIF(raw_user_meta_data->>'avatar_url', ''), "
                    "raw_user_meta_data->>'picture') FROM auth.users "
                    "WHERE id = ANY(CAST(:ids AS uuid[]))"
                ),
                {"ids": [str(i) for i in ids]},
            ).all()
    except Exception as exc:
        logger.warning("auth.users avatar lookup failed (non-fatal): %s", exc)
        return {}
    return {uid: safe_avatar_url(url) for uid, url in rows}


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
    if normalize_invite_role(target.role) == "admin":
        raise HTTPException(status_code=403, detail="Cannot modify the workspace admin")


def _assert_same_org(auth: AuthContext, target: Profile) -> None:
    if not auth.org_id or target.organization_id != auth.org_id:
        raise HTTPException(status_code=404, detail="Team member not found")


@router.get("/members", response_model=TeamMembersListResponse)
def list_team_members(
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """List workspace admins and invited/accepted sales reps in the caller's organization."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    updated = sync_pending_invites_for_joined_members(db, auth.org_id)
    updated += reattach_accepted_invite_members(db, auth.org_id)
    if updated:
        db.commit()

    profiles = (
        db.query(Profile)
        .filter(org_team_roster_clause(auth.org_id))
        .order_by(Profile.created_at.asc())
        .all()
    )

    # The signed-in admin always belongs on their own team list.
    if auth.profile and all(str(profile.id) != str(auth.user_id) for profile in profiles):
        if auth.profile.organization_id == auth.org_id:
            profiles = [auth.profile, *profiles]

    avatars = _avatar_urls(db, [profile.id for profile in profiles])
    members: list[TeamMemberResponse] = []
    for profile in profiles:
        email = resolve_profile_email(db, profile)
        member = _serialize_member(profile, email, auth.user_id)
        member.avatar_url = avatars.get(member.id)
        members.append(member)

    return TeamMembersListResponse(members=members)


@router.post("/members/{member_id}/nudge", response_model=NudgeResponse)
def nudge_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    sender = ((auth.profile.full_name if auth.profile else None) or "").strip()
    try:
        sent, at = nudge_rep(db, auth.org_id, member_id, sender)
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    db.commit()
    return NudgeResponse(sent=sent, nudged_at=at)


@router.patch("/members/{member_id}/role", response_model=TeamMemberResponse)
def update_team_member_role(
    member_id: UUID,
    body: UpdateMemberRoleBody,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    new_role = normalize_invite_role(body.role)
    if new_role == "admin" and auth.role != "admin":
        raise HTTPException(
            status_code=403, detail="Only workspace admins can assign the admin role"
        )

    target = db.query(Profile).filter(Profile.id == member_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Team member not found")
    _assert_same_org(auth, target)
    _can_manage_target(auth, target)

    target.role = new_role
    db.commit()
    db.refresh(target)

    email = resolve_profile_email(db, target)
    return _serialize_member(target, email, auth.user_id)


@router.delete("/members/{member_id}")
def remove_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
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
