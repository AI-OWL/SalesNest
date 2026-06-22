"""
Two-role model: admin | salesrep.

Legacy values (owner, manager, superadmin, rep) are normalized on read.
"""

from __future__ import annotations

CANONICAL_ROLES = frozenset({"admin", "salesrep"})
LEGACY_ADMIN_ROLES = frozenset({"owner", "manager", "superadmin", "admin"})
LEGACY_REP_ROLES = frozenset({"rep", "salesrep"})


def normalize_role(role: str | None) -> str:
    """Map any stored/legacy role string to admin or salesrep."""
    if not role:
        return "salesrep"
    value = role.lower().strip()
    if value in LEGACY_ADMIN_ROLES:
        return "admin"
    if value in LEGACY_REP_ROLES:
        return "salesrep"
    return "salesrep"


def is_admin_role(role: str | None) -> bool:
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
