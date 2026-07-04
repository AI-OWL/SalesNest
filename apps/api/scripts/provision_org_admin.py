#!/usr/bin/env python3
"""
Provision a new customer org + org-admin account (backend-only).

Creates Supabase auth user with temp password, organization row, profile link,
and sends welcome email via Resend when configured.

Requires: DB_MODE=supabase, SUPABASE_SERVICE_ROLE_KEY, DIRECT_URL (via apps/api/.env)

Usage (from apps/api):

  PYTHONPATH=. python scripts/provision_org_admin.py \\
    --email admin@customer.com --org-name "Acme Corp"

  # Optional display name:
  PYTHONPATH=. python scripts/provision_org_admin.py \\
    --email admin@customer.com --org-name "Acme Corp" --admin-name "Jane Admin"

HTTP alternative (when API is running):

  curl -X POST "$API_URL/api/internal/provision-org" \\
    -H "Content-Type: application/json" \\
    -H "X-Provision-Key: $PROVISION_SERVICE_KEY" \\
    -d '{"email":"admin@customer.com","org_name":"Acme Corp"}'
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import settings  # noqa: E402
from app.database import get_db_session  # noqa: E402
from app.features.org_provision.service import provision_org_admin  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Provision org + org-admin (SalesNest backend)")
    parser.add_argument("--email", required=True, help="Org admin login email")
    parser.add_argument(
        "--org-name", required=True, dest="org_name", help="Organization display name"
    )
    parser.add_argument(
        "--admin-name", dest="admin_name", default=None, help="Optional admin display name"
    )
    args = parser.parse_args()

    if settings.DB_MODE == "local":
        print(
            "DB_MODE=local: use Supabase mode for customer provisioning (this script needs auth admin).",
            file=sys.stderr,
        )
        return 2

    try:
        with get_db_session() as db:
            result = provision_org_admin(
                db,
                email=args.email,
                org_name=args.org_name,
                admin_name=args.admin_name,
            )
            db.commit()
    except ValueError as exc:
        print(f"Provisioning failed: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"Provisioning failed: {exc}", file=sys.stderr)
        return 1

    print("Provisioned organization admin")
    print(f"  Organization: {result.organization_name} ({result.organization_id})")
    print(f"  Admin email:  {result.email}")
    print(f"  User ID:      {result.user_id}")
    print(f"  Login URL:    {result.login_url}")
    if result.email_sent:
        print("  Email:        welcome email sent via Resend")
    else:
        print(f"  Email:        NOT sent ({result.email_error or 'RESEND_API_KEY unset'})")
        print(f"  Temp password: {result.temporary_password}")
        print()
        print("Share the credentials securely with the customer.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
