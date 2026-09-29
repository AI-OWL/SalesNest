"""Shared FastAPI dependencies for Company Information routes."""

from app.features.auth import require_minimum_role_ctx
from app.features.auth.rbac import UserRole


def require_manager():
    """Org admins only (two-role model)."""
    return require_minimum_role_ctx(UserRole.ADMIN)
