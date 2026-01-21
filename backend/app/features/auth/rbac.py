"""
Role-Based Access Control (RBAC) Dependencies

Production-level RBAC system for SalesNest.
Provides role-based authorization guards and utilities.
"""

import logging
from enum import Enum
from typing import List, Optional
from uuid import UUID

from fastapi import Depends, HTTPException, status

from app.database import get_db_session
from app.models import Profile

from .routes import get_current_user

logger = logging.getLogger(__name__)


class UserRole(str, Enum):
    """User roles in the system"""

    SUPERADMIN = "superadmin"
    ADMIN = "admin"
    MANAGER = "manager"
    SALESREP = "salesrep"


# Role hierarchy (higher number = more permissions)
ROLE_HIERARCHY = {
    UserRole.SALESREP: 1,
    UserRole.MANAGER: 2,
    UserRole.ADMIN: 3,
    UserRole.SUPERADMIN: 4,
}


def normalize_role(raw_role: Optional[str]) -> UserRole:
    """
    Normalize legacy / inconsistent role strings into a supported UserRole.

    Legacy mappings:
    - rep, user -> salesrep
    - admin -> admin
    - manager -> manager
    - superadmin -> superadmin
    """
    if not raw_role:
        return UserRole.SALESREP

    value = str(raw_role).strip().lower()
    if value in {"rep", "user", "salesrep"}:
        return UserRole.SALESREP
    if value == "manager":
        return UserRole.MANAGER
    if value == "admin":
        return UserRole.ADMIN
    if value == "superadmin":
        return UserRole.SUPERADMIN

    # Fail secure: default to least privileged role
    return UserRole.SALESREP


async def get_user_role(user) -> UserRole:
    """
    Get user role from database profile.

    Args:
        user: Authenticated user object from get_current_user

    Returns:
        UserRole enum value

    Raises:
        HTTPException: If user profile not found or role is invalid
    """
    from app.config import settings

    # Local mode: return admin role for dev user
    if settings.DB_MODE == "local":
        return UserRole.SUPERADMIN

    try:
        with get_db_session() as db:
            # Convert user.id to UUID (handle both string and UUID types)
            user_uuid = UUID(str(user.id)) if isinstance(user.id, str) else user.id
            profile = db.query(Profile).filter(Profile.id == user_uuid).first()

            if not profile:
                logger.warning(f"Profile not found for user {user.id}, defaulting to SALESREP role")
                return UserRole.SALESREP

            return normalize_role(profile.role)
    except Exception as e:
        logger.error(f"Error fetching user role for {user.id}: {e}")
        # Default to SALESREP role on error (fail secure)
        return UserRole.SALESREP


def require_role(allowed_roles: List[UserRole]):
    """
    Dependency factory to require specific roles.

    Usage:
        @router.get("/admin-only")
        async def admin_endpoint(user_role: UserRole = Depends(require_role([UserRole.ADMIN]))):
            ...

    Args:
        allowed_roles: List of roles that can access the endpoint

    Returns:
        Dependency function that checks user role
    """

    async def role_checker(
        user=Depends(get_current_user),
        user_role: UserRole = Depends(get_user_role),
    ) -> UserRole:
        if user_role not in allowed_roles:
            logger.warning(
                f"User {user.id} with role {user_role.value} attempted to access endpoint requiring {[r.value for r in allowed_roles]}"
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required roles: {[r.value for r in allowed_roles]}",
            )
        return user_role

    return role_checker


def require_minimum_role(minimum_role: UserRole):
    """
    Dependency factory to require minimum role level (hierarchical).

    Usage:
        @router.get("/manager-or-above")
        async def manager_endpoint(user_role: UserRole = Depends(require_minimum_role(UserRole.MANAGER))):
            ...

    Args:
        minimum_role: Minimum role required (uses role hierarchy)

    Returns:
        Dependency function that checks user role
    """

    async def role_checker(
        user=Depends(get_current_user),
        user_role: UserRole = Depends(get_user_role),
    ) -> UserRole:
        user_level = ROLE_HIERARCHY.get(user_role, 0)
        required_level = ROLE_HIERARCHY.get(minimum_role, 999)

        if user_level < required_level:
            logger.warning(
                f"User {user.id} with role {user_role.value} (level {user_level}) attempted to access endpoint requiring {minimum_role.value} (level {required_level})"
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Minimum role required: {minimum_role.value}",
            )
        return user_role

    return role_checker


# Convenience dependencies for common role checks
require_superadmin = require_role([UserRole.SUPERADMIN])
require_admin_panel = require_role([UserRole.ADMIN, UserRole.SUPERADMIN])
require_manager_or_higher = require_minimum_role(UserRole.MANAGER)
require_authenticated = require_minimum_role(UserRole.SALESREP)  # Any authenticated user


def can_access_resource(user_id: str, resource_user_id: str, user_role: UserRole) -> bool:
    """
    Check if user can access a resource.

    Rules:
    - Admins can access any resource
    - Users can only access their own resources

    Args:
        user_id: ID of the requesting user
        resource_user_id: ID of the resource owner
        user_role: Role of the requesting user

    Returns:
        True if access is allowed, False otherwise
    """
    if user_role in {UserRole.ADMIN, UserRole.SUPERADMIN}:
        return True
    return str(user_id) == str(resource_user_id)


async def get_user_role_dependency(
    user=Depends(get_current_user),
) -> UserRole:
    """
    Simple dependency to get user role (for use in endpoints that need role info).

    Usage:
        @router.get("/some-endpoint")
        async def some_endpoint(user_role: UserRole = Depends(get_user_role_dependency)):
            if user_role == UserRole.ADMIN:
                ...
    """
    return await get_user_role(user)
