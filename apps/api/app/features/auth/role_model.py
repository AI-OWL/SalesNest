"""
Role model: owner | admin | salesrep | salesnest-admin.

Owner inherits every admin permission and can switch dealerships.
Admin is scoped to one dealership and cannot open the owner portfolio.
salesnest-admin is internal SalesNest staff (cross-tenant ops) — not a client role.
"""

from __future__ import annotations

CANONICAL_ROLES = frozenset({"owner", "admin", "salesrep", "salesnest-admin"})
PLATFORM_ADMIN_ROLES = frozenset({"salesnest-admin", "salesnest_admin"})
LEGACY_OWNER_ROLES = frozenset({"owner", "group_owner"})
LEGACY_ADMIN_ROLES = frozenset({"manager", "superadmin", "admin"})
LEGACY_REP_ROLES = frozenset({"rep", "salesrep", "learner", "sales_rep", "sales-rep"})


def normalize_role(role: str | None) -> str:
    """Map any stored/legacy role string to a canonical role."""
    if not role:
        return "salesrep"
    value = role.lower().strip().replace("_", "-")
    if value in PLATFORM_ADMIN_ROLES or value == "salesnest-admin":
        return "salesnest-admin"
    if value in LEGACY_OWNER_ROLES:
        return "owner"
    if value in LEGACY_ADMIN_ROLES:
        return "admin"
    if value in LEGACY_REP_ROLES:
        return "salesrep"
    return "salesrep"


def is_platform_admin_role(role: str | None) -> bool:
    """Internal SalesNest ops console user (not a customer tenant role)."""
    if not role:
        return False
    value = role.lower().strip().replace("_", "-")
    return value in PLATFORM_ADMIN_ROLES or value == "salesnest-admin"


def is_owner_role(role: str | None) -> bool:
    return normalize_role(role) == "owner"


def is_admin_role(role: str | None) -> bool:
    """True for owner and dealership admin (staff who can manage a unit)."""
    if is_platform_admin_role(role):
        return False
    return normalize_role(role) in {"owner", "admin"}


def is_dealership_admin_role(role: str | None) -> bool:
    if is_platform_admin_role(role):
        return False
    return normalize_role(role) == "admin"


def default_role_for_signup(*, email: str = "", full_name: str = "") -> str:
    """New signups: test-prefix users become admin; everyone else starts as salesrep."""
    if _is_test_user(email=email, full_name=full_name):
        return "admin"
    return "salesrep"


def org_creator_role() -> str:
    """Users who create/complete a team workspace are admins."""
    return "admin"


def _is_test_user(*, email: str = "", full_name: str = "") -> bool:
    e = (email or "").lower().strip()
    n = (full_name or "").lower().strip()
    return e.startswith("test") or n.startswith("test")
