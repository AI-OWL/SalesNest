#!/usr/bin/env python3
"""
Migrate application roles to a two-role model: admin | salesrep.

Updates:
  - profiles.role          owner, manager, superadmin → admin; rep → salesrep
  - team_invitations.role  owner, manager → admin; rep → salesrep
  - team_invite_links.role   owner, manager → admin; rep → salesrep
  - rbac_role_permissions    merges owner/manager/admin permissions under admin

Also updates DB CHECK constraints when present (profiles, team_invitations).

Usage (from apps/api):

  PYTHONPATH=. python scripts/migrate_roles_to_admin_salesrep.py --dry-run
  PYTHONPATH=. python scripts/migrate_roles_to_admin_salesrep.py --apply

Requires DATABASE_URL / DIRECT_URL (or DB_MODE=supabase) loaded from apps/api/.env.
"""

from __future__ import annotations

import argparse
import sys
from collections import Counter
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import text  # noqa: E402

from app.database import get_db_session  # noqa: E402
from app.models.rbac_role_permissions import RbacRolePermission  # noqa: E402

PROMOTE_TO_ADMIN = frozenset({"owner", "manager", "superadmin"})
CANONICAL_ADMIN = "admin"
CANONICAL_SALESREP = "salesrep"

ADMIN_PERMISSIONS = (
    "admin_panel",
    "manage_users",
    "manage_roles",
    "view_audit_logs",
    "manage_hatch",
    "manage_teams",
    "view_team_dashboard",
    "view_team_members",
    "manage_team_members",
)

SALESREP_PERMISSIONS = ("view_own_data",)


def count_profile_roles(db) -> Counter[str]:
    rows = db.execute(
        text("SELECT role, COUNT(*) FROM profiles GROUP BY role ORDER BY role")
    ).fetchall()
    return Counter({str(role or "(null)"): int(count) for role, count in rows})


def count_invitation_roles(db) -> Counter[str]:
    rows = db.execute(
        text("SELECT role, COUNT(*) FROM team_invitations GROUP BY role ORDER BY role")
    ).fetchall()
    return Counter({str(role or "(null)"): int(count) for role, count in rows})


def count_invite_link_roles(db) -> Counter[str]:
    rows = db.execute(
        text("SELECT role, COUNT(*) FROM team_invite_links GROUP BY role ORDER BY role")
    ).fetchall()
    return Counter({str(role or "(null)"): int(count) for role, count in rows})


def list_invalid_profile_roles(db) -> list[tuple]:
    return db.execute(
        text(
            """
            SELECT id, email, role
            FROM profiles
            WHERE role IS NULL
               OR lower(trim(role)) NOT IN ('admin', 'salesrep')
            """
        )
    ).fetchall()


def migrate_profiles_sql(db, *, apply: bool) -> tuple[int, int, int]:
    promoted = db.execute(
        text(
            """
            SELECT COUNT(*) FROM profiles
            WHERE lower(trim(role)) IN ('owner', 'manager', 'superadmin')
            """
        )
    ).scalar_one()
    test_promoted = db.execute(
        text(
            """
            SELECT COUNT(*) FROM profiles
            WHERE lower(trim(email)) LIKE 'test%'
               OR lower(trim(full_name)) LIKE 'test%'
            """
        )
    ).scalar_one()
    rep_norm = db.execute(
        text("SELECT COUNT(*) FROM profiles WHERE lower(trim(role)) = 'rep'")
    ).scalar_one()

    if apply:
        db.execute(
            text(
                """
                UPDATE profiles SET role = 'admin', updated_at = NOW()
                WHERE lower(trim(role)) IN ('owner', 'manager', 'superadmin')
                """
            )
        )
        db.execute(
            text(
                """
                UPDATE profiles SET role = 'admin', updated_at = NOW()
                WHERE lower(trim(email)) LIKE 'test%'
                   OR lower(trim(full_name)) LIKE 'test%'
                """
            )
        )
        db.execute(
            text(
                """
                UPDATE profiles SET role = 'salesrep', updated_at = NOW()
                WHERE lower(trim(role)) = 'rep'
                """
            )
        )
        db.flush()

    return int(promoted), int(rep_norm), int(test_promoted)


def migrate_invitations_sql(db, *, apply: bool) -> int:
    changed = db.execute(
        text(
            """
            SELECT COUNT(*) FROM team_invitations
            WHERE lower(trim(role)) IN ('owner', 'manager', 'rep')
            """
        )
    ).scalar_one()
    if apply:
        db.execute(
            text(
                """
                UPDATE team_invitations SET role = 'admin'
                WHERE lower(trim(role)) IN ('owner', 'manager')
                """
            )
        )
        db.execute(
            text(
                """
                UPDATE team_invitations SET role = 'salesrep'
                WHERE lower(trim(role)) = 'rep'
                """
            )
        )
        db.flush()
    return int(changed)


def migrate_invite_links_sql(db, *, apply: bool) -> int:
    changed = db.execute(
        text(
            """
            SELECT COUNT(*) FROM team_invite_links
            WHERE lower(trim(role)) IN ('owner', 'manager', 'rep')
            """
        )
    ).scalar_one()
    if apply:
        db.execute(
            text(
                """
                UPDATE team_invite_links SET role = 'admin'
                WHERE lower(trim(role)) IN ('owner', 'manager')
                """
            )
        )
        db.execute(
            text(
                """
                UPDATE team_invite_links SET role = 'salesrep'
                WHERE lower(trim(role)) = 'rep'
                """
            )
        )
        db.flush()
    return int(changed)


def migrate_rbac(db, *, apply: bool) -> tuple[int, int]:
    """Merge owner/manager/superadmin permissions into admin; keep salesrep."""
    legacy_roles = ("owner", "manager", "superadmin")
    permission_keys: set[str] = set(ADMIN_PERMISSIONS)

    rows = (
        db.query(RbacRolePermission.permission_key)
        .filter(RbacRolePermission.role.in_((*legacy_roles, CANONICAL_ADMIN)))
        .distinct()
        .all()
    )
    permission_keys.update(str(row[0]) for row in rows if row[0])

    added = 0
    removed = 0

    if apply:
        for key in sorted(permission_keys):
            exists = (
                db.query(RbacRolePermission)
                .filter(
                    RbacRolePermission.role == CANONICAL_ADMIN,
                    RbacRolePermission.permission_key == key,
                )
                .first()
            )
            if not exists:
                db.add(RbacRolePermission(role=CANONICAL_ADMIN, permission_key=key))
                added += 1

        for key in SALESREP_PERMISSIONS:
            exists = (
                db.query(RbacRolePermission)
                .filter(
                    RbacRolePermission.role == CANONICAL_SALESREP,
                    RbacRolePermission.permission_key == key,
                )
                .first()
            )
            if not exists:
                db.add(RbacRolePermission(role=CANONICAL_SALESREP, permission_key=key))
                added += 1

        removed = (
            db.query(RbacRolePermission)
            .filter(RbacRolePermission.role.in_(legacy_roles))
            .delete(synchronize_session=False)
        )
        # Drop manager rows — permissions now live on admin
        removed += (
            db.query(RbacRolePermission)
            .filter(RbacRolePermission.role == "manager")
            .delete(synchronize_session=False)
        )
    else:
        legacy_count = (
            db.query(RbacRolePermission)
            .filter(RbacRolePermission.role.in_((*legacy_roles, "manager")))
            .count()
        )
        removed = legacy_count
        admin_existing = {
            row[0]
            for row in db.query(RbacRolePermission.permission_key)
            .filter(RbacRolePermission.role == CANONICAL_ADMIN)
            .all()
        }
        added = len(permission_keys - admin_existing)

    return added, removed


def update_role_constraints(db, *, apply: bool) -> None:
    invalid_profiles = list_invalid_profile_roles(db)
    invalid_invites = db.execute(
        text(
            """
            SELECT id, email, role FROM team_invitations
            WHERE role IS NULL OR lower(trim(role)) NOT IN ('admin', 'salesrep')
            """
        )
    ).fetchall()

    if invalid_profiles or invalid_invites:
        print("Cannot add role constraints — invalid rows remain:", file=sys.stderr)
        for row in invalid_profiles:
            print(f"  profile {row[0]} {row[1]!r} role={row[2]!r}", file=sys.stderr)
        for row in invalid_invites:
            print(f"  invitation {row[0]} {row[1]!r} role={row[2]!r}", file=sys.stderr)
        raise RuntimeError("Role normalization incomplete; fix rows above and re-run.")

    statements = [
        "ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check",
        "ALTER TABLE profiles ADD CONSTRAINT profiles_role_check "
        "CHECK (role IN ('admin', 'salesrep'))",
        "ALTER TABLE team_invitations DROP CONSTRAINT IF EXISTS chk_invitation_role",
        "ALTER TABLE team_invitations ADD CONSTRAINT chk_invitation_role "
        "CHECK (role IN ('admin', 'salesrep'))",
    ]
    if not apply:
        print("  (constraints would be updated to admin | salesrep only)")
        return
    for stmt in statements:
        db.execute(text(stmt))


def print_counter(title: str, counter: Counter[str]) -> None:
    print(title)
    if not counter:
        print("  (no rows)")
        return
    for role, count in sorted(counter.items()):
        print(f"  {role}: {count}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Migrate roles to two-role model: admin and salesrep.",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply updates and commit (default is dry-run).",
    )
    args = parser.parse_args()
    apply = bool(args.apply)

    print("SalesNest role migration → admin | salesrep")
    print(f"Mode: {'APPLY' if apply else 'DRY RUN'}")
    print()

    try:
        with get_db_session() as db:
            print_counter("profiles.role (before):", count_profile_roles(db))
            print_counter("team_invitations.role (before):", count_invitation_roles(db))
            print_counter("team_invite_links.role (before):", count_invite_link_roles(db))
            print()

            promoted, rep_norm, test_promoted = migrate_profiles_sql(db, apply=apply)
            invite_changes = migrate_invitations_sql(db, apply=apply)
            link_changes = migrate_invite_links_sql(db, apply=apply)
            rbac_added, rbac_removed = migrate_rbac(db, apply=apply)

            if apply:
                db.flush()

            print("Planned changes:" if not apply else "Applied changes:")
            print(f"  profiles → admin:        {promoted}")
            print(f"  profiles test→admin:     {test_promoted}")
            print(f"  profiles rep→salesrep:   {rep_norm}")
            print(f"  team_invitations:        {invite_changes}")
            print(f"  team_invite_links:       {link_changes}")
            print(f"  rbac permissions added:  {rbac_added}")
            print(f"  rbac legacy rows removed:{rbac_removed}")
            print()

            update_role_constraints(db, apply=apply)

            if apply:
                db.commit()
                print_counter("profiles.role (after):", count_profile_roles(db))
                print_counter("team_invitations.role (after):", count_invitation_roles(db))
                print_counter("team_invite_links.role (after):", count_invite_link_roles(db))
                print()
                print("Migration committed successfully.")
            else:
                print("Dry run complete. Re-run with --apply to commit.")
    except Exception as exc:
        print(f"Migration failed: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
