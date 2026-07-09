#!/usr/bin/env python3
"""
Repair pending team invitations for reps who already logged in.

Use when admins still see "pending" invites and cannot assign courses, but reps
can sign in (they used the emailed temp password instead of the invite link).

Requires: apps/api/.env with DIRECT_URL (or DATABASE_URL), DB_MODE=supabase recommended.

Usage (from apps/api):

  # Dry-run — report only, no writes
  PYTHONPATH=. python scripts/repair_pending_team_invites.py \\
    --admin-email calebbrown@coughlincars.com --dry-run

  # Apply fixes for Caleb's Coughlin Kia workspace
  PYTHONPATH=. python scripts/repair_pending_team_invites.py \\
    --admin-email calebbrown@coughlincars.com

  # By org name
  PYTHONPATH=. python scripts/repair_pending_team_invites.py \\
    --org-name "Coughlin Kia Pataskala"
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Optional
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import func  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import get_db_session  # noqa: E402
from app.features.invitations.service import (  # noqa: E402
    is_invite_pending,
    sync_pending_invites_for_joined_members,
)
from app.features.settings.profile_email import resolve_profile_email  # noqa: E402
from app.features.team.org_rep_roster import (  # noqa: E402
    list_invited_accepted_rep_ids,
    org_team_roster_clause,
    profile_is_invited_accepted_rep,
)
from app.models import Organization, Profile, TeamInvitation  # noqa: E402


def _find_org_id(
    db,
    *,
    admin_email: Optional[str],
    org_name: Optional[str],
    org_id: Optional[UUID],
) -> tuple[UUID, str]:
    if org_id is not None:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            raise ValueError(f"Organization not found: {org_id}")
        return org.id, org.name or str(org.id)

    if admin_email:
        email_norm = admin_email.strip().lower()
        admin = db.query(Profile).filter(func.lower(func.trim(Profile.email)) == email_norm).first()
        if not admin or not admin.organization_id:
            raise ValueError(
                f"No workspace admin profile with organization found for {admin_email!r}. "
                "Try --org-name instead."
            )
        org = db.query(Organization).filter(Organization.id == admin.organization_id).first()
        org_label = org.name if org and org.name else str(admin.organization_id)
        return admin.organization_id, org_label

    if org_name:
        org = (
            db.query(Organization)
            .filter(func.lower(func.trim(Organization.name)) == org_name.strip().lower())
            .first()
        )
        if not org:
            raise ValueError(f"Organization not found by name: {org_name!r}")
        return org.id, org.name or str(org.id)

    raise ValueError("Provide --admin-email, --org-name, or --org-id")


def _print_roster(db, org_id: UUID) -> None:
    reps = (
        db.query(Profile)
        .filter(org_team_roster_clause(org_id))
        .order_by(Profile.created_at.asc())
        .all()
    )
    rep_ids = list_invited_accepted_rep_ids(db, org_id)
    print(f"\nTeam roster ({len(reps)} members, {len(rep_ids)} assignable reps):")
    for profile in reps:
        email = resolve_profile_email(db, profile)
        assignable = profile_is_invited_accepted_rep(db, profile, org_id) or (
            (profile.role or "").lower() == "admin"
        )
        flag = "assignable" if assignable else "admin-only"
        print(
            f"  - {profile.full_name or email or profile.id} "
            f"<{email}> role={profile.role} [{flag}]"
        )


def _print_pending(db, org_id: UUID) -> None:
    invites = (
        db.query(TeamInvitation)
        .filter(TeamInvitation.organization_id == org_id)
        .order_by(TeamInvitation.created_at.desc())
        .all()
    )
    pending = [i for i in invites if is_invite_pending(i)]
    print(f"\nInvitations: {len(invites)} total, {len(pending)} still pending")
    for inv in pending:
        print(f"  - pending: {inv.email} (role={inv.role})")
    for inv in invites:
        if inv.status == "accepted":
            print(f"  - accepted: {inv.email}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Repair stuck pending team invitations")
    parser.add_argument(
        "--admin-email",
        help="Workspace admin email (e.g. calebbrown@coughlincars.com)",
    )
    parser.add_argument("--org-name", help="Organization display name")
    parser.add_argument("--org-id", help="Organization UUID")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Report what would change without committing",
    )
    args = parser.parse_args()

    if not args.admin_email and not args.org_name and not args.org_id:
        parser.error("Provide --admin-email, --org-name, or --org-id")

    org_id_arg = UUID(args.org_id) if args.org_id else None

    print(f"DB_MODE={settings.DB_MODE}")
    if settings.DB_MODE == "local":
        print(
            "Warning: DB_MODE=local — point DIRECT_URL at Supabase for production repair.",
            file=sys.stderr,
        )

    try:
        with get_db_session() as db:
            org_id, org_label = _find_org_id(
                db,
                admin_email=args.admin_email,
                org_name=args.org_name,
                org_id=org_id_arg,
            )
            print(f"Organization: {org_label} ({org_id})")

            print("\n--- Before repair ---")
            _print_pending(db, org_id)
            _print_roster(db, org_id)

            if args.dry_run:
                from app.features.invitations.service import _find_invitee_profile_by_email

                print("\n--- Dry-run: would attempt acceptance for ---")
                pending = (
                    db.query(TeamInvitation)
                    .filter(
                        TeamInvitation.organization_id == org_id,
                        TeamInvitation.status == "pending",
                        TeamInvitation.invite_type == "email",
                    )
                    .all()
                )
                for inv in pending:
                    em = (inv.email or "").strip().lower()
                    member = _find_invitee_profile_by_email(db, em)
                    if member:
                        print(
                            f"  - {em}: profile {member.id} "
                            f"(org_id={member.organization_id or 'NULL'}) → accept invite"
                        )
                    else:
                        print(f"  - {em}: no login profile yet — still waiting for rep to sign in")
                print("\nDry-run complete (no changes written).")
                return 0

            updated = sync_pending_invites_for_joined_members(db, org_id)
            print(f"\nRepaired {updated} invitation(s).")

            print("\n--- After repair ---")
            _print_pending(db, org_id)
            _print_roster(db, org_id)

            still_pending = (
                db.query(TeamInvitation)
                .filter(
                    TeamInvitation.organization_id == org_id,
                    TeamInvitation.status == "pending",
                )
                .count()
            )
            if still_pending:
                print(
                    f"\nNote: {still_pending} invite(s) still pending — "
                    "those reps have not created a login yet.",
                )
            else:
                print("\nAll email invites are accepted. Admin can assign courses.")

    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"Repair failed: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
