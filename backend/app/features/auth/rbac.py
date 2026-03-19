"""
RBAC — Role-Based Access Control
Defines role hierarchy and utility functions.

Canonical roles: owner, admin, manager, salesrep
- owner/admin are org-wide
- manager/salesrep can be per-team (future enhancement)

For FastAPI dependencies, use context.py:
  require_admin(), require_org(), require_minimum_role_ctx(), etc.
"""

import enum
import logging

from fastapi import Depends, HTTPException

from app.database import get_db_session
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
# FastAPI dependency: admin panel access
# Defined here for backward-compat; admin/audit routes import it from rbac.
# routes.py does NOT import from rbac.py so there is no circular dependency.
# ---------------------------------------------------------------------------

# Deferred import to avoid circular-import at module load time.
# FastAPI resolves Depends lazily, so using a factory function is safe.
def require_admin_panel():
    """
    Returns a FastAPI dependency callable that enforces owner/admin access.
    Usage:  user: dict = Depends(require_admin_panel)
    """
    raise NotImplementedError("Use Depends(require_admin_panel) — see _admin_panel_dep below")


# Replace the stub with the real async dependency after defining it.
# We break the import cycle by importing get_current_user inside a
# module-level try/except that fires once when rbac.py is first loaded.
try:
    from app.features.auth.routes import get_current_user as _get_current_user  # noqa: E402

    async def _admin_panel_dep(user=Depends(_get_current_user)) -> dict:
        """Verifies caller has owner or admin role; returns raw user dict."""
        user_id = (
            user.get("sub")
            if isinstance(user, dict)
            else str(getattr(user, "id", ""))
        )
        if not user_id:
            raise HTTPException(status_code=401, detail="Cannot determine user identity")

        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile:
                raise HTTPException(status_code=403, detail="Profile not found")
            role = (profile.role or "salesrep").lower()
            if role == "superadmin":
                role = "owner"
            if role not in ("owner", "admin"):
                raise HTTPException(status_code=403, detail="Admin access required")

        return user

    # Expose as the public name so `Depends(require_admin_panel)` works
    require_admin_panel = _admin_panel_dep  # type: ignore[assignment]

except Exception as _rbac_import_err:
    import logging as _logging
    _logging.getLogger(__name__).warning(
        f"require_admin_panel dependency could not be wired: {_rbac_import_err}"
    )
