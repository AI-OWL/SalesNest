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

from app.database import get_db_session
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
