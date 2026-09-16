#!/usr/bin/env python3
"""
Create (or update) a group-owner login with a multi-branch demo portfolio.

Default:
  email:    test3owner@gmail.com
  password: test3owner
  role:     owner

Seeds ~12 Kia/Toyota dealerships across US states with manager contacts and
training KPI overlays so the branch catalog shows Needs attention / Warning /
Needs setup / Good + onboarding filters.

Usage (from apps/api):

  PYTHONPATH=. python scripts/create_owner_test_user.py
"""

from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import text  # noqa: E402

from app.database import get_db_session, get_supabase_admin  # noqa: E402
from app.models.organizations import Organization  # noqa: E402
from app.models.owner_portfolio import OwnerStoreKpi  # noqa: E402
from app.models.profiles import Profile  # noqa: E402

DEFAULT_EMAIL = "test3owner@gmail.com"
DEFAULT_PASSWORD = "test3owner"
DEFAULT_NAME = "Test 3 Owner"
GROUP_NAME = "Test 3 Owner Group"

# name, brand, city, region, manager_name, manager_email, kpi overlay
DEMO_BRANCHES: list[dict] = [
    {
        "name": "Kia of Austin",
        "brand": "Kia",
        "city": "Austin",
        "region": "TX",
        "manager": "Maya Ortiz",
        "email": "maya.ortiz@kiaaustin.demo",
        "kpi": {
            "module_completion_pct": 12,
            "active_new_hires": 6,
            "avg_onboarding_days": 28,
            "high_risk_dropoffs": 5,
            "avg_quiz_score": 61,
            "lead_to_sale_pct": 11,
            "csi_score": 78,
        },
    },
    {
        "name": "Kia of Dallas",
        "brand": "Kia",
        "city": "Dallas",
        "region": "TX",
        "manager": "Jordan Lee",
        "email": "jordan.lee@kiadallas.demo",
        "kpi": {
            "module_completion_pct": 38,
            "active_new_hires": 4,
            "avg_onboarding_days": 22,
            "high_risk_dropoffs": 3,
            "avg_quiz_score": 68,
            "lead_to_sale_pct": 14,
            "csi_score": 82,
        },
    },
    {
        "name": "Kia of Houston",
        "brand": "Kia",
        "city": "Houston",
        "region": "TX",
        "manager": "Priya Shah",
        "email": "priya.shah@kiahouston.demo",
        "kpi": {
            "module_completion_pct": 55,
            "active_new_hires": 5,
            "avg_onboarding_days": 16,
            "high_risk_dropoffs": 1,
            "avg_quiz_score": 74,
            "lead_to_sale_pct": 17,
            "csi_score": 86,
        },
    },
    {
        "name": "Kia of Atlanta",
        "brand": "Kia",
        "city": "Atlanta",
        "region": "GA",
        "manager": "Chris Nguyen",
        "email": "chris.nguyen@kiaatl.demo",
        "kpi": {
            "module_completion_pct": 72,
            "active_new_hires": 3,
            "avg_onboarding_days": 12,
            "high_risk_dropoffs": 0,
            "avg_quiz_score": 81,
            "lead_to_sale_pct": 19,
            "csi_score": 90,
        },
    },
    {
        "name": "Kia of Miami",
        "brand": "Kia",
        "city": "Miami",
        "region": "FL",
        "manager": "Sofia Alvarez",
        "email": "sofia.alvarez@kiamiami.demo",
        "kpi": {
            "module_completion_pct": 48,
            "active_new_hires": 7,
            "avg_onboarding_days": 19,
            "high_risk_dropoffs": 2,
            "avg_quiz_score": 70,
            "lead_to_sale_pct": 15,
            "csi_score": 84,
        },
    },
    {
        "name": "Kia of Orlando",
        "brand": "Kia",
        "city": "Orlando",
        "region": "FL",
        "manager": None,
        "email": None,
        "kpi": None,  # needs setup
    },
    {
        "name": "Kia of Los Angeles",
        "brand": "Kia",
        "city": "Los Angeles",
        "region": "CA",
        "manager": "Alex Kim",
        "email": "alex.kim@kiala.demo",
        "kpi": {
            "module_completion_pct": 88,
            "active_new_hires": 2,
            "avg_onboarding_days": 10,
            "high_risk_dropoffs": 0,
            "avg_quiz_score": 86,
            "lead_to_sale_pct": 21,
            "csi_score": 93,
        },
    },
    {
        "name": "Kia of San Diego",
        "brand": "Kia",
        "city": "San Diego",
        "region": "CA",
        "manager": "Riley Chen",
        "email": "riley.chen@kiasd.demo",
        "kpi": {
            "module_completion_pct": 64,
            "active_new_hires": 4,
            "avg_onboarding_days": 15,
            "high_risk_dropoffs": 1,
            "avg_quiz_score": 77,
            "lead_to_sale_pct": 18,
            "csi_score": 88,
        },
    },
    {
        "name": "Kia of Chicago",
        "brand": "Kia",
        "city": "Chicago",
        "region": "IL",
        "manager": "Sam Patel",
        "email": "sam.patel@kiachicago.demo",
        "kpi": {
            "module_completion_pct": 25,
            "active_new_hires": 8,
            "avg_onboarding_days": 26,
            "high_risk_dropoffs": 6,
            "avg_quiz_score": 58,
            "lead_to_sale_pct": 10,
            "csi_score": 75,
        },
    },
    {
        "name": "Kia of Denver",
        "brand": "Kia",
        "city": "Denver",
        "region": "CO",
        "manager": "Taylor Brooks",
        "email": "taylor.brooks@kiadenver.demo",
        "kpi": {
            "module_completion_pct": 91,
            "active_new_hires": 1,
            "avg_onboarding_days": 9,
            "high_risk_dropoffs": 0,
            "avg_quiz_score": 89,
            "lead_to_sale_pct": 22,
            "csi_score": 95,
        },
    },
    {
        "name": "Toyota of Plano",
        "brand": "Toyota",
        "city": "Plano",
        "region": "TX",
        "manager": "Nina Park",
        "email": "nina.park@toyota-plano.demo",
        "kpi": {
            "module_completion_pct": 41,
            "active_new_hires": 3,
            "avg_onboarding_days": 18,
            "high_risk_dropoffs": 2,
            "avg_quiz_score": 71,
            "lead_to_sale_pct": 16,
            "csi_score": 85,
        },
    },
    {
        "name": "Toyota of Phoenix",
        "brand": "Toyota",
        "city": "Phoenix",
        "region": "AZ",
        "manager": None,
        "email": None,
        "kpi": None,
    },
]


def _find_auth_user_id(admin, email: str) -> str | None:
    try:
        page = admin.auth.admin.list_users()
        users = getattr(page, "users", None) or getattr(page, "data", None) or []
        for user in users:
            if str(getattr(user, "email", "") or "").lower() == email:
                return str(user.id)
    except Exception:
        pass
    return None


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


def _ensure_migration_columns(db) -> None:
    db.execute(text("ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check"))
    db.execute(
        text(
            "ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check "
            "CHECK (role IN ('owner', 'admin', 'salesrep'))"
        )
    )
    for stmt in (
        "ALTER TABLE public.owner_store_kpis ADD COLUMN IF NOT EXISTS module_completion_pct double precision",
        "ALTER TABLE public.owner_store_kpis ADD COLUMN IF NOT EXISTS active_new_hires integer",
        "ALTER TABLE public.owner_store_kpis ADD COLUMN IF NOT EXISTS avg_onboarding_days double precision",
        "ALTER TABLE public.owner_store_kpis ADD COLUMN IF NOT EXISTS high_risk_dropoffs integer",
        "ALTER TABLE public.owner_store_kpis ADD COLUMN IF NOT EXISTS avg_quiz_score double precision",
        "ALTER TABLE public.owner_store_kpis ADD COLUMN IF NOT EXISTS dna_completion_pct double precision",
    ):
        try:
            db.execute(text(stmt))
        except Exception:
            db.rollback()


def _upsert_store(db, group_id, spec: dict) -> Organization:
    store = (
        db.query(Organization)
        .filter(Organization.parent_id == group_id, Organization.name == spec["name"])
        .first()
    )
    if store is None:
        store = Organization(
            id=uuid.uuid4(),
            name=spec["name"],
            kind="dealership",
            parent_id=group_id,
            industry="automotive",
            hatch_enabled=True,
            settings={},
        )
        db.add(store)
        db.flush()

    store.brand = spec["brand"]
    store.location_city = spec["city"]
    store.location_region = spec["region"]
    store.location_name = spec["name"]
    store.kind = "dealership"
    store.hatch_enabled = True
    settings = dict(store.settings) if isinstance(store.settings, dict) else {}
    if spec.get("manager"):
        settings["contact_name"] = spec["manager"]
    if spec.get("email"):
        settings["contact_email"] = spec["email"]
    store.settings = settings
    db.flush()
    return store


def _upsert_kpi(db, org_id, kpi: dict | None) -> None:
    row = db.query(OwnerStoreKpi).filter(OwnerStoreKpi.organization_id == org_id).first()
    if kpi is None:
        if row:
            db.delete(row)
        return
    if row is None:
        row = OwnerStoreKpi(id=uuid.uuid4(), organization_id=org_id)
        db.add(row)
    row.lead_to_sale_pct = kpi.get("lead_to_sale_pct")
    row.csi_score = kpi.get("csi_score")
    row.module_completion_pct = kpi.get("module_completion_pct")
    row.active_new_hires = kpi.get("active_new_hires")
    row.avg_onboarding_days = kpi.get("avg_onboarding_days")
    row.high_risk_dropoffs = kpi.get("high_risk_dropoffs")
    row.avg_quiz_score = kpi.get("avg_quiz_score")
    dna = kpi.get("dna_completion_pct")
    if dna is None and kpi.get("module_completion_pct") is not None:
        # Demo heuristic when DNA not set: slightly ahead of module completion
        dna = min(100.0, round(float(kpi["module_completion_pct"]) * 0.85 + 20, 0))
    row.dna_completion_pct = dna
    db.flush()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Create owner QA user + multi-branch demo portfolio"
    )
    parser.add_argument("--email", default=DEFAULT_EMAIL)
    parser.add_argument("--password", default=DEFAULT_PASSWORD)
    parser.add_argument("--full-name", dest="full_name", default=DEFAULT_NAME)
    args = parser.parse_args()

    email = args.email.strip().lower()
    password = args.password
    full_name = args.full_name.strip() or DEFAULT_NAME

    try:
        with get_db_session() as db:
            _ensure_migration_columns(db)
            user_id = _ensure_auth_user(db, email, password, full_name)
            uid = uuid.UUID(user_id)

            profile = db.query(Profile).filter(Profile.id == uid).first()
            group = None
            if profile and profile.organization_id:
                group = (
                    db.query(Organization)
                    .filter(Organization.id == profile.organization_id)
                    .first()
                )
                if group and group.parent_id:
                    group = (
                        db.query(Organization).filter(Organization.id == group.parent_id).first()
                    )

            if group is None:
                group = Organization(
                    id=uuid.uuid4(),
                    name=GROUP_NAME,
                    kind="group",
                    industry="automotive",
                    hatch_enabled=True,
                )
                db.add(group)
                db.flush()

            group.kind = "group"
            group.name = GROUP_NAME

            stores: list[Organization] = []
            for spec in DEMO_BRANCHES:
                store = _upsert_store(db, group.id, spec)
                _upsert_kpi(db, store.id, spec.get("kpi"))
                stores.append(store)

            first = stores[0]
            if profile is None:
                profile = Profile(
                    id=uid,
                    email=email,
                    full_name=full_name,
                    role="owner",
                    organization_id=group.id,
                    active_unit_id=first.id,
                    onboarding_completed=True,
                    account_type="team",
                    onboarding_path="team",
                    onboarding_data={"must_change_password": False},
                )
                db.add(profile)
            else:
                profile.email = email
                profile.full_name = full_name
                profile.role = "owner"
                profile.organization_id = group.id
                profile.active_unit_id = first.id
                profile.onboarding_completed = True
                od = (
                    dict(profile.onboarding_data)
                    if isinstance(profile.onboarding_data, dict)
                    else {}
                )
                od["must_change_password"] = False
                profile.onboarding_data = od

            db.commit()
    except Exception as exc:
        print(f"Failed: {exc}", file=sys.stderr)
        return 1

    print("Owner test user ready (multi-branch demo)")
    print(f"  Email:     {email}")
    print(f"  Password:  {password}")
    print(f"  Role:      owner")
    print(f"  User ID:   {user_id}")
    print(f"  Group:     {GROUP_NAME}")
    print(f"  Branches:  {len(DEMO_BRANCHES)}")
    for spec in DEMO_BRANCHES:
        print(f"    - {spec['name']} ({spec['brand']} · {spec['city']}, {spec['region']})")
    print()
    print("Sign in at /auth/login — land on /owner/locations with filters + category sections.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
