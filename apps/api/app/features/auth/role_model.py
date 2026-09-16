"""
Three-role model: owner | admin | salesrep.

Owner inherits every admin permission and can switch dealerships.
Admin is scoped to one dealership and cannot open the owner portfolio.
"""

from __future__ import annotations

CANONICAL_ROLES = frozenset({"owner", "admin", "salesrep"})
LEGACY_OWNER_ROLES = frozenset({"owner", "group_owner"})
LEGACY_ADMIN_ROLES = frozenset({"manager", "superadmin", "admin"})
LEGACY_REP_ROLES = frozenset({"rep", "salesrep", "learner"})


def normalize_role(role: str | None) -> str:
    """Map any stored/legacy role string to owner, admin, or salesrep."""
    if not role:
        return "salesrep"
    value = role.lower().strip()
    if value in LEGACY_OWNER_ROLES:
        return "owner"
    if value in LEGACY_ADMIN_ROLES:
        return "admin"
    if value in LEGACY_REP_ROLES:
        return "salesrep"
    return "salesrep"


def is_owner_role(role: str | None) -> bool:
    return normalize_role(role) == "owner"


def is_admin_role(role: str | None) -> bool:
    """True for owner and dealership admin (staff who can manage a unit)."""
    return normalize_role(role) in {"owner", "admin"}


def is_dealership_admin_role(role: str | None) -> bool:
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
