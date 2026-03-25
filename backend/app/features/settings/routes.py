"""
Settings API — profile fields live in Profile + JSON `sn_app` inside onboarding_data.
"""

from __future__ import annotations

import io
import json
import logging
import zipfile
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.database import get_db
from app.features.auth import AuthContext, UserRole, get_auth_context, require_minimum_role_ctx
from app.features.storage.data import StorageData
from app.models import Profile, TrainingSession

logger = logging.getLogger(__name__)

router = APIRouter()

SN_APP_KEY = "sn_app"


def _sn_app(profile: Profile) -> Dict[str, Any]:
    od = profile.onboarding_data or {}
    raw = od.get(SN_APP_KEY)
    return dict(raw) if isinstance(raw, dict) else {}


def _merge_sn_app(profile: Profile, updates: Dict[str, Any]) -> None:
    od = dict(profile.onboarding_data or {})
    inner = _sn_app(profile)
    inner.update(updates)
    od[SN_APP_KEY] = inner
    profile.onboarding_data = od
    flag_modified(profile, "onboarding_data")


class ProfilePatchBody(BaseModel):
    full_name: Optional[str] = None
    job_title: Optional[str] = None
    phone: Optional[str] = None
    timezone: Optional[str] = None
    language: Optional[str] = None
    company: Optional[str] = None
    industry: Optional[str] = None


class PasswordPatchBody(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8)


class RolePatchBody(BaseModel):
    role: str


@router.get("/profile")
async def get_settings_profile(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    sn = _sn_app(p)
    settings_out = {
        "job_title": sn.get("job_title"),
        "phone": sn.get("phone"),
        "timezone": sn.get("timezone"),
        "language": sn.get("language"),
        "company": sn.get("company"),
        "industry": sn.get("industry"),
        "custom_avatar_url": sn.get("custom_avatar_url"),
    }
    return {
        "full_name": p.full_name or "",
        "settings": {k: v for k, v in settings_out.items() if v is not None},
    }


@router.patch("/profile")
async def patch_settings_profile(
    body: ProfilePatchBody,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    if body.full_name is not None:
        p.full_name = body.full_name.strip() or None
    updates = {}
    if body.job_title is not None:
        updates["job_title"] = body.job_title
    if body.phone is not None:
        updates["phone"] = body.phone
    if body.timezone is not None:
        updates["timezone"] = body.timezone
    if body.language is not None:
        updates["language"] = body.language
    if body.company is not None:
        updates["company"] = body.company
    if body.industry is not None:
        updates["industry"] = body.industry
    if updates:
        _merge_sn_app(p, updates)
    db.commit()
    return {"ok": True}


@router.post("/profile/avatar")
async def upload_profile_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    data = await file.read()
    if len(data) > 2_500_000:
        raise HTTPException(status_code=400, detail="Image too large (max ~2.5MB)")
    ct = file.content_type or "image/jpeg"
    if ct not in ("image/jpeg", "image/png", "image/webp", "image/gif"):
        raise HTTPException(status_code=400, detail="Use JPEG, PNG, WebP, or GIF")
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}.get(
        ct, "jpg"
    )
    filename = f"avatar-{auth.user_id}.{ext}"
    try:
        storage = StorageData()
        url = storage.save_public_file(filename, data, ct)
    except Exception as e:
        logger.warning("Avatar upload failed: %s", e)
        raise HTTPException(status_code=500, detail="Could not store image") from e
    _merge_sn_app(p, {"custom_avatar_url": url})
    db.commit()
    return {"avatar_url": url}


@router.patch("/password")
async def change_password(
    body: PasswordPatchBody,
    auth: AuthContext = Depends(get_auth_context),
):
    from app.config import settings
    from app.database import get_supabase, get_supabase_admin

    if settings.DB_MODE != "supabase" or not auth.email:
        raise HTTPException(
            status_code=400,
            detail="Password change is only available with Supabase authentication.",
        )
    supabase = get_supabase()
    admin = get_supabase_admin()
    if not supabase or not admin:
        raise HTTPException(status_code=503, detail="Auth service unavailable")
    try:
        sign = supabase.auth.sign_in_with_password(
            {"email": auth.email, "password": body.current_password}
        )
        if not sign or not sign.user:
            raise HTTPException(status_code=401, detail="Current password is incorrect")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Current password is incorrect") from None
    try:
        admin.auth.admin.update_user_by_id(str(auth.user_id), {"password": body.new_password})
    except Exception as e:
        logger.exception("Password update failed")
        raise HTTPException(status_code=500, detail="Could not update password") from e
    return {"ok": True}


@router.get("/team/members")
async def list_team_members(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    if not auth.org_id:
        return {"members": []}
    rows = (
        db.query(Profile)
        .filter(Profile.organization_id == auth.org_id)
        .order_by(Profile.created_at.asc())
        .all()
    )
    members = []
    for r in rows:
        members.append(
            {
                "id": str(r.id),
                "full_name": r.full_name or r.email or "Member",
                "email": r.email or "",
                "role": (r.role or "salesrep").lower(),
                "status": "active",
                "joined_at": r.created_at.isoformat() if r.created_at else None,
                "is_current_user": str(r.id) == str(auth.user_id),
            }
        )
    return {"members": members}


@router.patch("/team/members/{member_id}/role")
async def patch_team_member_role(
    member_id: str,
    body: RolePatchBody,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.MANAGER)),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    target = db.query(Profile).filter(Profile.id == member_id).first()
    if not target or str(target.organization_id) != str(auth.org_id):
        raise HTTPException(status_code=404, detail="Member not found")
    if str(target.id) == str(auth.user_id):
        raise HTTPException(status_code=400, detail="Cannot change your own role here")
    new_role = body.role.lower().strip()
    allowed = {"salesrep", "rep", "manager", "admin", "owner", "viewer"}
    if new_role not in allowed:
        raise HTTPException(status_code=400, detail="Invalid role")
    if new_role == "rep":
        new_role = "salesrep"
    if auth.role == "manager" and new_role not in ("salesrep", "rep"):
        raise HTTPException(status_code=403, detail="Managers may only assign rep role")
    if new_role in ("owner", "admin") and auth.role not in ("owner", "admin"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    target.role = new_role
    db.commit()
    return {"ok": True}


@router.delete("/team/members/{member_id}")
async def remove_team_member(
    member_id: str,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.MANAGER)),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    target = db.query(Profile).filter(Profile.id == member_id).first()
    if not target or str(target.organization_id) != str(auth.org_id):
        raise HTTPException(status_code=404, detail="Member not found")
    if str(target.id) == str(auth.user_id):
        raise HTTPException(status_code=400, detail="Cannot remove yourself")
    if (target.role or "").lower() == "owner":
        raise HTTPException(status_code=400, detail="Cannot remove organization owner")
    target.organization_id = None
    db.commit()
    return {"ok": True}


@router.get("/appearance")
async def get_appearance(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    sn = _sn_app(p)
    appearance = sn.get("appearance") or {}
    return {"appearance": appearance}


@router.patch("/appearance")
async def patch_appearance(
    body: Dict[str, Any],
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    sn = _sn_app(p)
    current = dict(sn.get("appearance") or {})
    for k, v in body.items():
        if k in ("theme", "accent_color", "font_size", "density"):
            current[k] = v
    _merge_sn_app(p, {"appearance": current})
    db.commit()
    return {"ok": True, "appearance": current}


@router.get("/assistant")
async def get_assistant(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    sn = _sn_app(p)
    return {"assistant": sn.get("assistant") or {}}


@router.patch("/assistant")
async def patch_assistant(
    body: Dict[str, Any],
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    sn = _sn_app(p)
    current = dict(sn.get("assistant") or {})
    current.update(body)
    _merge_sn_app(p, {"assistant": current})
    db.commit()
    return {"ok": True, "assistant": current}


@router.post("/export-data")
async def export_user_data(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Profile not found")
    sessions = (
        db.query(TrainingSession)
        .filter(TrainingSession.user_id == auth.user_id)
        .order_by(TrainingSession.created_at.desc())
        .limit(500)
        .all()
    )
    summaries = []
    for s in sessions:
        summaries.append(
            {
                "id": str(s.id),
                "status": s.status,
                "session_type": s.session_type,
                "created_at": s.created_at.isoformat() if s.created_at else None,
                "completed_at": s.completed_at.isoformat() if s.completed_at else None,
                "duration_seconds": s.duration_seconds,
            }
        )
    payload = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": {
            "email": p.email,
            "full_name": p.full_name,
            "role": p.role,
            "sn_app": _sn_app(p),
        },
        "training_sessions": summaries,
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("salesnest-export/profile_and_sessions.json", json.dumps(payload, indent=2))
    buf.seek(0)
    from fastapi.responses import Response

    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={
            "Content-Disposition": 'attachment; filename="salesnest-my-data.zip"',
        },
    )


@router.delete("/history")
async def clear_training_history(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Remove this user's training sessions (cascades transcripts & scores)."""
    q = db.query(TrainingSession).filter(TrainingSession.user_id == auth.user_id)
    count = q.count()
    q.delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted_sessions": count}
