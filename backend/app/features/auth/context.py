"""
AuthContext - Consolidated authentication, profile lookup, and role validation.

This module provides a single dependency that handles auth, profile lookup,
and role validation in one database call. Routes use this instead of the
scattered _get_org_id() pattern.

Usage:
    @router.post("/endpoint")
    async def endpoint(auth: AuthContext = Depends(require_admin())):
        service.do_thing(auth.org_id)
"""

from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from fastapi import Depends, HTTPException

from app.database import get_db_session
from app.models.profiles import Profile

from .rbac import UserRole, has_minimum_role, has_permission
from .routes import get_current_user


@dataclass
class AuthContext:
    """All auth state needed by routes - single DB lookup."""

    user_id: UUID
    org_id: Optional[UUID]
    role: str
    email: str
    profile: Profile

    @property
    def is_owner(self) -> bool:
        return self.role in ("owner", "superadmin")

    @property
    def is_admin(self) -> bool:
        return self.role in ("owner", "admin", "superadmin")


def _extract_user_id(user) -> str:
    """Handle MockUser, Supabase user object, or dict."""
    if hasattr(user, "id"):
        return str(user.id)
    if isinstance(user, dict):
        return str(user.get("sub") or user.get("id"))
    raise ValueError("Cannot extract user ID")


async def get_auth_context(user=Depends(get_current_user)) -> AuthContext:
    """Core dependency: auth + profile lookup in one call."""
    user_id = _extract_user_id(user)

    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        db.expunge(profile)

        role = profile.role.lower() if profile.role else "salesrep"
        if role == "superadmin":
            role = "owner"
        if role == "rep":
            role = "salesrep"

        return AuthContext(
            user_id=UUID(str(profile.id)),
            org_id=profile.organization_id,
            role=role,
            email=profile.email or "",
            profile=profile,
        )


def require_org():
    """Requires user to belong to an organization."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.org_id:
            raise HTTPException(status_code=400, detail="User has no organization")
        return auth

    return _dep


def require_admin():
    """Requires owner/admin role + organization membership."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.org_id:
            raise HTTPException(status_code=400, detail="User has no organization")
        if not auth.is_admin:
            raise HTTPException(status_code=403, detail="Admin access required")
        return auth

    return _dep


def require_role_ctx(*roles: UserRole):
    """Requires one of the specified roles."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if auth.role not in [r.value for r in roles]:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return auth

    return _dep


def require_minimum_role_ctx(minimum: UserRole):
    """Requires role >= minimum in hierarchy."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not has_minimum_role(auth.role, minimum):
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return auth

    return _dep


def require_permission_ctx(permission: str):
    """Requires specific permission from database matrix."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not has_permission(auth.role, permission):
            raise HTTPException(status_code=403, detail="Permission denied")
        return auth

    return _dep
