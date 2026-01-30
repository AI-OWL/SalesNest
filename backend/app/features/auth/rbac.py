"""
RBAC — Role-Based Access Control
Defines role hierarchy and FastAPI guard dependencies.

Canonical roles: owner, admin, manager, salesrep
- owner/admin are org-wide
- manager/salesrep can be per-team (future enhancement)
"""

import enum
import logging
from typing import Optional

from fastapi import Depends, HTTPException

from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.models.profiles import Profile
from app.models.rbac_role_permissions import RbacRolePermission

logger = logging.getLogger(__name__)


class UserRole(str, enum.Enum):
    OWNER = "owner"
    ADMIN = "admin"
    MANAGER = "manager"
    SALESREP = "salesrep"


# Ordered from highest to lowest privilege
ROLE_HIERARCHY = [
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.SALESREP,
]


def role_level(role: str) -> int:
    """Return numeric level for a role (lower = more privileged)."""
    # Handle legacy role names
    normalized = role.lower()
    if normalized == "superadmin":
        normalized = "owner"
    try:
        return ROLE_HIERARCHY.index(UserRole(normalized))
    except (ValueError, KeyError):
        return len(ROLE_HIERARCHY)  # unknown roles get lowest privilege


def has_minimum_role(user_role: str, required_role: UserRole) -> bool:
    """Check if *user_role* meets or exceeds *required_role* in the hierarchy."""
    return role_level(user_role) <= role_level(required_role.value)


# ---------------------------------------------------------------------------
# Permission Matrix Functions
# ---------------------------------------------------------------------------


def has_permission(user_role: str, permission: str) -> bool:
    """
    Check if role has specific permission from the database matrix.
    Returns True if the (role, permission) row exists.
    """
    # Normalize legacy role names
    normalized_role = user_role.lower()
    if normalized_role == "superadmin":
        normalized_role = "owner"

    with get_db_session() as db:
        row = (
            db.query(RbacRolePermission)
            .filter(
                RbacRolePermission.role == normalized_role,
                RbacRolePermission.permission_key == permission,
            )
            .first()
        )
        return row is not None


# ---------------------------------------------------------------------------
# FastAPI Dependencies
# ---------------------------------------------------------------------------


def _get_profile(user_id: str) -> Optional[Profile]:
    with get_db_session() as db:
        return db.query(Profile).filter(Profile.id == user_id).first()


def require_role(*roles: UserRole):
    """Dependency that ensures the user has one of the listed roles."""

    async def _guard(user: dict = Depends(get_current_user)):
        profile = _get_profile(user["sub"])
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        # Normalize legacy roles
        user_role = profile.role.lower()
        if user_role == "superadmin":
            user_role = "owner"
        if user_role not in [r.value for r in roles]:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    return _guard


def require_minimum_role(minimum: UserRole):
    """Dependency that ensures the user's role is >= *minimum* in the hierarchy."""

    async def _guard(user: dict = Depends(get_current_user)):
        profile = _get_profile(user["sub"])
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        if not has_minimum_role(profile.role, minimum):
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    return _guard


def require_permission(permission: str):
    """
    FastAPI dependency that checks permission from the database matrix.
    Use for fine-grained access control based on permission keys.
    """

    async def _guard(user: dict = Depends(get_current_user)):
        profile = _get_profile(user["sub"])
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        if not has_permission(profile.role, permission):
            raise HTTPException(status_code=403, detail="Permission denied")
        return user

    return _guard


# ---------------------------------------------------------------------------
# Convenience aliases
# ---------------------------------------------------------------------------

# DEPRECATED: Use require_admin() from context.py for new code.
# These guards are based on role hierarchy. For fine-grained access control,
# use require_permission() with specific permission keys from the database.
#
# Migration path:
#   Old: require_admin_panel
#   New: require_permission("admin_panel")
#
#   Old: require_role(UserRole.OWNER, UserRole.ADMIN)
#   New: require_permission("manage_users") or similar specific permission
require_admin_panel = require_role(UserRole.OWNER, UserRole.ADMIN)
require_owner = require_role(UserRole.OWNER)
