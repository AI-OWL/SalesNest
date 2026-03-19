"""
Settings Routes — Profile, appearance, and account management.
"""

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.database import get_db_session
from app.features.auth import AuthContext, get_auth_context
from app.models.profiles import Profile

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Pydantic Schemas ─────────────────────────────────────────────────────────

class ProfileResponse(BaseModel):
    id: str
    email: Optional[str] = None
    full_name: Optional[str] = None
    role: str
    account_type: Optional[str] = None
    organization_id: Optional[str] = None
    onboarding_completed: bool
    settings: Optional[dict] = None


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    job_title: Optional[str] = None
    phone: Optional[str] = None
    timezone: Optional[str] = None
    language: Optional[str] = None


class AppearanceSettings(BaseModel):
    theme: Optional[str] = None
    accent_color: Optional[str] = None
    font_size: Optional[str] = None
    sidebar_collapsed: Optional[bool] = None
    show_labels: Optional[bool] = None
    density: Optional[str] = None


class AssistantSettings(BaseModel):
    ocean_preset: Optional[str] = None
    ocean_custom: Optional[dict] = None
    tts_provider: Optional[str] = None
    tts_voice: Optional[str] = None
    tts_speed: Optional[float] = None
    auto_start: Optional[bool] = None
    barge_in: Optional[bool] = None
    filler_words: Optional[bool] = None
    response_length: Optional[str] = None
    memory_enabled: Optional[bool] = None
    context_window: Optional[str] = None


# ── Profile Routes ─────────────────────────────────────────────────────────

@router.get("/profile", response_model=ProfileResponse)
async def get_profile(auth: AuthContext = Depends(get_auth_context)):
    """Get the current user's profile/settings."""
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        settings = profile.onboarding_data or {}
        return {
            "id": str(profile.id),
            "email": profile.email,
            "full_name": profile.full_name,
            "role": profile.role or "salesrep",
            "account_type": profile.account_type,
            "organization_id": str(profile.organization_id) if profile.organization_id else None,
            "onboarding_completed": bool(profile.onboarding_completed),
            "settings": settings.get("user_settings", {}),
        }


@router.patch("/profile")
async def update_profile(
    payload: ProfileUpdate,
    auth: AuthContext = Depends(get_auth_context),
):
    """Update the current user's profile."""
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        if payload.full_name is not None:
            profile.full_name = payload.full_name.strip()

        # Store extended fields in onboarding_data.user_settings
        data = profile.onboarding_data or {}
        user_settings = data.get("user_settings", {})

        for field in ("job_title", "phone", "timezone", "language"):
            val = getattr(payload, field)
            if val is not None:
                user_settings[field] = val

        data["user_settings"] = user_settings
        profile.onboarding_data = data
        db.flush()

        return {"success": True, "full_name": profile.full_name}


@router.get("/appearance")
async def get_appearance(auth: AuthContext = Depends(get_auth_context)):
    """Get appearance settings."""
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        data = profile.onboarding_data or {}
        appearance = data.get("appearance", {
            "theme": "dark",
            "accent_color": "red",
            "font_size": "default",
            "sidebar_collapsed": False,
            "show_labels": True,
            "density": "default",
        })
        return {"appearance": appearance}


@router.patch("/appearance")
async def update_appearance(
    payload: AppearanceSettings,
    auth: AuthContext = Depends(get_auth_context),
):
    """Update appearance settings."""
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        data = profile.onboarding_data or {}
        appearance = data.get("appearance", {})
        update = payload.model_dump(exclude_none=True)
        appearance.update(update)
        data["appearance"] = appearance
        profile.onboarding_data = data
        db.flush()
        return {"success": True, "appearance": appearance}


@router.get("/assistant")
async def get_assistant_settings(auth: AuthContext = Depends(get_auth_context)):
    """Get AI assistant settings."""
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        data = profile.onboarding_data or {}
        assistant = data.get("assistant", {
            "ocean_preset": "professional",
            "tts_provider": "openai",
            "tts_voice": "nova",
            "tts_speed": 1.0,
            "auto_start": False,
            "barge_in": True,
            "filler_words": True,
            "response_length": "moderate",
            "memory_enabled": True,
            "context_window": "last_10",
        })
        return {"assistant": assistant}


@router.patch("/assistant")
async def update_assistant_settings(
    payload: AssistantSettings,
    auth: AuthContext = Depends(get_auth_context),
):
    """Update AI assistant settings."""
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")

        data = profile.onboarding_data or {}
        assistant = data.get("assistant", {})
        update = payload.model_dump(exclude_none=True)
        assistant.update(update)
        data["assistant"] = assistant
        profile.onboarding_data = data
        db.flush()
        return {"success": True, "assistant": assistant}


@router.get("/team/members")
async def get_team_members(auth: AuthContext = Depends(get_auth_context)):
    """Get all members of the current user's organization."""
    with get_db_session() as db:
        if not auth.org_id:
            return {"members": []}

        members = db.query(Profile).filter(
            Profile.organization_id == auth.org_id
        ).all()

        return {
            "members": [
                {
                    "id": str(m.id),
                    "full_name": m.full_name or "Unknown",
                    "email": m.email or "",
                    "role": m.role or "salesrep",
                    "status": "active",
                    "joined_at": m.created_at.isoformat() if m.created_at else None,
                    "is_current_user": str(m.id) == str(auth.user_id),
                }
                for m in members
            ]
        }


@router.patch("/team/members/{member_id}/role")
async def update_member_role(
    member_id: str,
    payload: dict,
    auth: AuthContext = Depends(get_auth_context),
):
    """Change a team member's role (admin/owner only)."""
    if auth.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Admin access required")

    new_role = payload.get("role")
    if new_role not in ("rep", "manager", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role")

    with get_db_session() as db:
        member = db.query(Profile).filter(
            Profile.id == member_id,
            Profile.organization_id == auth.org_id,
        ).first()
        if not member:
            raise HTTPException(status_code=404, detail="Member not found")
        if member.role == "owner":
            raise HTTPException(status_code=403, detail="Cannot change owner's role")

        member.role = new_role
        db.flush()
        return {"success": True, "role": new_role}


@router.delete("/team/members/{member_id}")
async def remove_team_member(
    member_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Remove a team member (admin/owner only, cannot remove owner)."""
    if auth.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Admin access required")

    if str(member_id) == str(auth.user_id):
        raise HTTPException(status_code=400, detail="Cannot remove yourself")

    with get_db_session() as db:
        member = db.query(Profile).filter(
            Profile.id == member_id,
            Profile.organization_id == auth.org_id,
        ).first()
        if not member:
            raise HTTPException(status_code=404, detail="Member not found")
        if member.role == "owner":
            raise HTTPException(status_code=403, detail="Cannot remove the owner")

        member.organization_id = None
        member.role = "salesrep"
        db.flush()
        return {"success": True}
