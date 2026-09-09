from app.features.auth.rbac import UserRole, has_minimum_role
from app.features.auth.role_model import is_admin_role, is_owner_role, normalize_role


def test_owner_stays_owner_not_admin():
    assert normalize_role("owner") == "owner"
    assert is_owner_role("owner")
    assert is_admin_role("owner")
    assert is_admin_role("admin")
    assert not is_owner_role("admin")


def test_manager_still_maps_to_admin():
    assert normalize_role("manager") == "admin"
    assert normalize_role("superadmin") == "admin"


def test_owner_satisfies_admin_minimum():
    assert has_minimum_role("owner", UserRole.ADMIN)
    assert has_minimum_role("owner", UserRole.OWNER)
    assert not has_minimum_role("admin", UserRole.OWNER)
