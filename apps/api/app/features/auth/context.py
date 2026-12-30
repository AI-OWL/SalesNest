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

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db
from app.models.profiles import Profile

from .dev_auth import profile_for_user
from .rbac import UserRole, has_minimum_role, has_permission
from .role_model import is_admin_role, is_owner_role, is_platform_admin_role, normalize_role
from .routes import get_current_user

UNIT_HEADER = "x-salesnest-unit-id"


@dataclass
class AuthContext:
    """All auth state needed by routes - single DB lookup."""

    user_id: UUID
    org_id: Optional[UUID]
    role: str
    email: str
    profile: Profile
    home_org_id: Optional[UUID] = None

    def __post_init__(self) -> None:
        if self.home_org_id is None:
            self.home_org_id = self.org_id

    @property
    def is_admin(self) -> bool:
        return is_admin_role(self.role)

    @property
    def is_owner(self) -> bool:
        return is_owner_role(self.role)

    @property
    def is_platform_admin(self) -> bool:
        return is_platform_admin_role(self.role)


def _extract_user_id(user) -> str:
    """Handle MockUser, Supabase user object, or dict."""
    if hasattr(user, "id"):
        return str(user.id)
    if isinstance(user, dict):
        return str(user.get("sub") or user.get("id"))
    raise ValueError("Cannot extract user ID")


async def get_auth_context(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
    unit_header: Optional[str] = Header(None, alias="X-SalesNest-Unit-Id"),
) -> AuthContext:
    """Core dependency: auth + profile lookup on the request session (one pool checkout).

    Runs on every authenticated request, so the profile query goes to the threadpool;
    the tenant contextvar is set back here so it stays on the request's context.
    """
    user_id = _extract_user_id(user)

    def _load() -> tuple[Profile, str, Optional[UUID], Optional[UUID]]:
        profile = profile_for_user(db, UUID(str(user_id)))
        role = normalize_role(profile.role)
        home_org_id = profile.organization_id
        org_id = home_org_id
        if is_owner_role(role) and home_org_id:
            from app.features.owner_portfolio.tenancy import resolve_owner_active_org

            requested = (unit_header or "").strip() or (
                str(profile.active_unit_id) if profile.active_unit_id else ""
            )
            org_id = resolve_owner_active_org(db, home_org_id, requested) or home_org_id
        elif role == "admin":
            from .store_access import active_org_id

            org_id = active_org_id(profile, db)
        return profile, role, home_org_id, org_id

    profile, role, home_org_id, org_id = await run_in_threadpool(_load)

    from app.enterprise.tenant import set_current_org_id

    set_current_org_id(org_id)

    return AuthContext(
        user_id=UUID(str(profile.id)),
        org_id=org_id,
        home_org_id=home_org_id,
        role=role,
        email=profile.email or "",
        profile=profile,
    )


def require_owner():
    """Group owner only — dealership admins cannot use portfolio APIs."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.home_org_id:
            raise HTTPException(status_code=400, detail="User has no organization")
        if not auth.is_owner:
            raise HTTPException(status_code=403, detail="Owner access required")
        return auth

    return _dep


def require_org():
    """Requires user to belong to an organization."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.org_id:
            raise HTTPException(status_code=400, detail="User has no organization")
        return auth

    return _dep


def require_admin():
    """Requires admin role + organization membership."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.org_id:
            raise HTTPException(status_code=400, detail="User has no organization")
        if not auth.is_admin:
            raise HTTPException(status_code=403, detail="Admin access required")
        return auth

    return _dep


def require_salesnest_admin():
    """Internal SalesNest ops console — no organization required."""

    async def _dep(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if not auth.is_platform_admin:
            raise HTTPException(
                status_code=401,
                detail="SalesNest admin access required",
                headers={"WWW-Authenticate": "Bearer"},
            )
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
