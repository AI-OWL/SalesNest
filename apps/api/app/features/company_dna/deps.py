"""Shared FastAPI dependencies for Company DNA routes."""

from app.features.auth import require_minimum_role_ctx
from app.features.auth.rbac import UserRole


def require_manager():
    """Org admins and legacy manager/owner roles."""
    return require_minimum_role_ctx(UserRole.ADMIN)
