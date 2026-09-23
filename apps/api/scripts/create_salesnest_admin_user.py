#!/usr/bin/env python3
"""
Create (or update) the internal SalesNest ops admin login.

Default:
  email:    salesnest-admin@gmail.com
  password: salesnestadmin@2026
  role:     salesnest-admin

Usage (from apps/api, with the API venv — not .venv-cost-doc):

  source venv/bin/activate
  PYTHONPATH=. python scripts/create_salesnest_admin_user.py

  # or without activating:
  ./venv/bin/python scripts/create_salesnest_admin_user.py
"""

from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

try:
    from sqlalchemy import text  # noqa: E402
except ModuleNotFoundError as exc:
    venv_python = BACKEND_ROOT / "venv" / "bin" / "python"
    print(
        "Missing API dependencies (sqlalchemy).\n"
        "Activate the API virtualenv first, then re-run:\n\n"
        f"  cd {BACKEND_ROOT}\n"
        "  source venv/bin/activate\n"
        "  PYTHONPATH=. python scripts/create_salesnest_admin_user.py\n\n"
        "Or:\n\n"
        f"  {venv_python} scripts/create_salesnest_admin_user.py\n",
        file=sys.stderr,
    )
    raise SystemExit(1) from exc

from app.database import get_db_session, get_supabase_admin  # noqa: E402
from app.models.profiles import Profile  # noqa: E402

DEFAULT_EMAIL = "salesnest-admin@gmail.com"
DEFAULT_PASSWORD = "salesnestadmin@2026"
DEFAULT_NAME = "SalesNest Admin"
ROLE = "salesnest-admin"


def _find_auth_user_id(admin, email: str) -> str | None:
    normalized = email.strip().lower()
    page = 1
    while True:
        response = admin.auth.admin.list_users(page=page, per_page=200)
        users = getattr(response, "users", None) or []
        if not users:
            return None
        for user in users:
            user_email = (getattr(user, "email", None) or "").strip().lower()
            if user_email == normalized and getattr(user, "id", None):
                return str(user.id)
        if len(users) < 200:
            return None
        page += 1


def _auth_user_id_from_db(db, email: str) -> str | None:
    try:
        row = db.execute(
            text(
                "SELECT id::text FROM auth.users "
                "WHERE LOWER(TRIM(COALESCE(email, ''))) = :email LIMIT 1"
            ),
            {"email": email},
        ).fetchone()
        return str(row[0]) if row else None
    except Exception:
        return None


def _ensure_auth_user(db, email: str, password: str, full_name: str) -> str:
    admin = get_supabase_admin()
    if not admin:
        raise RuntimeError(
            "Supabase admin client is not configured. "
            "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in apps/api/.env"
        )

    existing_id = _auth_user_id_from_db(db, email) or _find_auth_user_id(admin, email)
    payload = {
        "password": password,
        "email_confirm": True,
        "user_metadata": {"full_name": full_name, "must_change_password": False},
    }
    if existing_id:
        admin.auth.admin.update_user_by_id(existing_id, payload)
        return existing_id

    try:
        result = admin.auth.admin.create_user({"email": email, **payload})
        return str(result.user.id)
    except Exception as exc:
        err = str(exc).lower()
        if "already" in err or "registered" in err or "duplicate" in err:
            found = _auth_user_id_from_db(db, email) or _find_auth_user_id(admin, email)
            if found:
                admin.auth.admin.update_user_by_id(found, payload)
                return found
        raise


def _ensure_role_constraint(db) -> None:
    db.execute(text("ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check"))
    db.execute(
        text(
            "ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check "
            "CHECK (role IN ('owner', 'admin', 'salesrep', 'salesnest-admin'))"
        )
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Create SalesNest platform admin user")
    parser.add_argument("--email", default=DEFAULT_EMAIL)
    parser.add_argument("--password", default=DEFAULT_PASSWORD)
    parser.add_argument("--full-name", dest="full_name", default=DEFAULT_NAME)
    args = parser.parse_args()

    email = args.email.strip().lower()
    password = args.password
    full_name = args.full_name.strip() or DEFAULT_NAME

    try:
        with get_db_session() as db:
            _ensure_role_constraint(db)
            user_id = _ensure_auth_user(db, email, password, full_name)
            uid = uuid.UUID(user_id)

            profile = db.query(Profile).filter(Profile.id == uid).first()
            if profile is None:
                profile = Profile(
                    id=uid,
                    email=email,
                    full_name=full_name,
                    role=ROLE,
                    organization_id=None,
                    onboarding_completed=True,
                    account_type="team",
                    onboarding_path=None,
                    onboarding_data={"must_change_password": False, "platform_admin": True},
                )
                db.add(profile)
            else:
                profile.email = email
                profile.full_name = full_name
                profile.role = ROLE
                profile.organization_id = None
                profile.onboarding_completed = True
                od = (
                    dict(profile.onboarding_data)
                    if isinstance(profile.onboarding_data, dict)
                    else {}
                )
                od["must_change_password"] = False
                od["platform_admin"] = True
                profile.onboarding_data = od

            db.commit()
    except Exception as exc:
        print(f"Failed: {exc}", file=sys.stderr)
        return 1

    print("SalesNest platform admin ready")
    print(f"  Email:     {email}")
    print(f"  Password:  {password}")
    print(f"  Role:      {ROLE}")
    print(f"  User ID:   {user_id}")
    print()
    print("Login: /auth/login → lands on /ops")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
