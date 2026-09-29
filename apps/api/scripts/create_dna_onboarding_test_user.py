#!/usr/bin/env python3
"""
Create a Supabase Auth user + SQLAlchemy profile for Company Information onboarding QA.

- Role: admin (test-prefix emails are always admin).
- onboarding_completed: False so the pilot Company Information wizard can run.

Requires: DB_MODE=supabase, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (via backend/.env or env).

Usage (from repo root or backend/):

  cd apps/api && PYTHONPATH=. python scripts/create_dna_onboarding_test_user.py

  PYTHONPATH=. python scripts/create_dna_onboarding_test_user.py \\
    --email you@example.com --password 'YourSecurePass1!' --role admin
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Resolve backend root (parent of scripts/)
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import settings  # noqa: E402
from app.database import get_db_session, get_supabase_admin  # noqa: E402
from app.models.profiles import Profile  # noqa: E402

DEFAULT_EMAIL = "dna-onboarding-admin@aiowl.org"
DEFAULT_PASSWORD = "TestDnaOnboarding2026!"
DEFAULT_FULL_NAME = "DNA Onboarding Test (Admin)"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Create onboarding test user (Supabase + profiles row)."
    )
    parser.add_argument(
        "--email", default=DEFAULT_EMAIL, help="Auth email (also stored on profile)"
    )
    parser.add_argument("--password", default=DEFAULT_PASSWORD, help="Initial password")
    parser.add_argument(
        "--role",
        choices=("admin", "salesrep"),
        default="admin",
        help="App role after signup (admin for workspace QA; salesrep for rep flows)",
    )
    parser.add_argument("--full-name", dest="full_name", default=DEFAULT_FULL_NAME)
    args = parser.parse_args()

    if settings.DB_MODE == "local":
        print(
            "DB_MODE=local: create users via your local auth flow; this script needs Supabase admin.",
            file=sys.stderr,
        )
        return 2

    supabase_admin = get_supabase_admin()
    if not supabase_admin:
        print(
            "Supabase admin client not configured (SUPABASE_SERVICE_ROLE_KEY / client).",
            file=sys.stderr,
        )
        return 2

    email = args.email.strip().lower()
    password = args.password
    full_name = args.full_name.strip() or "Test User"
    role = (
        "admin" if email.startswith("test") or full_name.lower().startswith("test") else args.role
    )

    try:
        result = supabase_admin.auth.admin.create_user(
            {
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"full_name": full_name},
            }
        )
        user_id = str(result.user.id)
    except Exception as e:
        err = str(e).lower()
        if "already" in err or "registered" in err or "duplicate" in err:
            print(
                f"Auth user already exists for {email}. Pick another --email or delete the user in Supabase.",
                file=sys.stderr,
            )
            return 1
        print(f"Supabase create_user failed: {e}", file=sys.stderr)
        return 1

    try:
        with get_db_session() as db:
            existing = db.query(Profile).filter(Profile.id == user_id).first()
            if not existing:
                db.add(
                    Profile(
                        id=user_id,
                        email=email,
                        full_name=full_name,
                        role=role,
                        onboarding_completed=False,
                        organization_id=None,
                    )
                )
            else:
                existing.email = email
                existing.full_name = full_name
                existing.role = role
                existing.onboarding_completed = False
                # Leave organization_id as-is if a trigger already set it; new users are typically None.
            db.commit()
    except Exception as e:
        print(
            f"Profile DB write failed (user {user_id} may exist in Auth without profile): {e}",
            file=sys.stderr,
        )
        return 1

    print("Created onboarding test user")
    print(f"  Email:    {email}")
    print(f"  Password: {password}")
    print(f"  Role:     {args.role}")
    print(f"  User ID:  {user_id}")
    print()
    print("Next steps:")
    print("  1. Ensure this email is listed in frontend/src/lib/firstTimeCompanyDnaOnboarding.ts")
    print("  2. Sign in at /auth/login — you should be routed to /onboarding/company-dna")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
