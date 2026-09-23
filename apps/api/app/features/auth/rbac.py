"""
RBAC — Role-Based Access Control (two-role model: admin | salesrep)
"""

import enum
import logging

from app.database import get_db_session
from app.models.rbac_role_permissions import RbacRolePermission

from .role_model import is_admin_role, normalize_role

logger = logging.getLogger(__name__)


class UserRole(str, enum.Enum):
    OWNER = "owner"
    ADMIN = "admin"
    SALESREP = "salesrep"
    SALESNEST_ADMIN = "salesnest-admin"


ROLE_HIERARCHY = [
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.SALESREP,
]


def role_level(role: str) -> int:
    """Return numeric level for a role (lower = more privileged)."""
    normalized = normalize_role(role)
    try:
        return ROLE_HIERARCHY.index(UserRole(normalized))
    except (ValueError, KeyError):
        return len(ROLE_HIERARCHY)


def has_minimum_role(user_role: str, required_role: UserRole) -> bool:
    """Check if *user_role* meets or exceeds *required_role* in the hierarchy."""
    return role_level(user_role) <= role_level(required_role.value)


def has_permission(user_role: str, permission: str) -> bool:
    """Check if role has specific permission from the database matrix."""
    normalized_role = normalize_role(user_role)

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
