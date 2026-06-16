"""
Local development auth — accepts the frontend `dev-token` bearer when DEBUG is enabled.

When connected to Supabase, profiles.id references auth.users.id — this module seeds
both before creating the dev profile row.
"""

from __future__ import annotations

import logging
import uuid
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.features.auth.role_model import org_creator_role
from app.models.organizations import Organization
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

DEV_AUTH_TOKEN = "dev-token"
DEV_SALESREP_TOKEN = "dev-salesrep-token"
DEV_USER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
DEV_SALESREP_USER_ID = uuid.UUID("00000000-0000-0000-0000-000000000003")
DEV_ORG_ID = uuid.UUID("00000000-0000-0000-0000-000000000002")
DEV_USER_EMAIL = "dev@localhost"
DEV_SALESREP_EMAIL = "salesrep1@dev.local"
DEV_USER_NAME = "Dev Admin"
DEV_SALESREP_NAME = "Sales Rep One"
DEV_ORG_NAME = "Dev Workspace"
DEV_AUTH_PASSWORD_DEFAULT = "DevLocalOnly1!"
DEV_SALESREP_PASSWORD_DEFAULT = "TestSalesRep1!"


def dev_auth_enabled() -> bool:
    """True when the API may accept the static local dev bearer token."""
    return bool(settings.DEBUG)


def is_dev_auth_token(token: str) -> bool:
    return dev_auth_enabled() and token in (DEV_AUTH_TOKEN, DEV_SALESREP_TOKEN)


def _auth_users_table_exists(db: Session) -> bool:
    try:
        row = db.execute(
            text(
                "SELECT 1 FROM information_schema.tables "
                "WHERE table_schema = 'auth' AND table_name = 'users' LIMIT 1"
            )
        ).first()
        return row is not None
    except Exception:
        return False


def _apply_dev_db_context(db: Session, user_id: uuid.UUID | None = None) -> None:
    """Set Supabase RLS JWT claims so the dev user row is visible to SQLAlchemy."""
    sub = str(user_id or DEV_USER_ID)
    try:
        db.execute(
            text("SELECT set_config('request.jwt.claim.sub', :sub, true)"),
            {"sub": sub},
        )
        db.execute(text("SELECT set_config('request.jwt.claim.role', 'authenticated', true)"))
    except Exception:
        logger.debug("[Auth] Could not set dev JWT claims (non-Supabase or no RLS)")


def ensure_dev_auth_user(db: Session) -> None:
    """Create auth.users + auth.identities row for the fixed dev user id when missing."""
    if not _auth_users_table_exists(db):
        return

    user_id = str(DEV_USER_ID)
    exists = db.execute(
        text("SELECT 1 FROM auth.users WHERE id = :id LIMIT 1"),
        {"id": user_id},
    ).first()
    if exists:
        return

    email_conflict = db.execute(
        text("SELECT id::text FROM auth.users WHERE lower(email) = lower(:email) LIMIT 1"),
        {"email": DEV_USER_EMAIL},
    ).first()
    if email_conflict:
        raise HTTPException(
            status_code=500,
            detail=(
                f"Email {DEV_USER_EMAIL} already exists in auth.users with id "
                f"{email_conflict[0]}, but dev auth expects {user_id}. "
                "Delete the conflicting user or run scripts/ensure_dev_local_user.py after cleanup."
            ),
        )

    password = getattr(settings, "DEV_AUTH_PASSWORD", None) or DEV_AUTH_PASSWORD_DEFAULT
    try:
        db.execute(text("CREATE EXTENSION IF NOT EXISTS pgcrypto"))
        encrypted = db.execute(
            text("SELECT crypt(:password, gen_salt('bf'))"),
            {"password": password},
        ).scalar_one()

        db.execute(
            text(
                """
                INSERT INTO auth.users (
                    id,
                    instance_id,
                    aud,
                    role,
                    email,
                    encrypted_password,
                    email_confirmed_at,
                    raw_app_meta_data,
                    raw_user_meta_data,
                    created_at,
                    updated_at,
                    confirmation_token,
                    email_change,
                    email_change_token_new,
                    recovery_token
                )
                VALUES (
                    CAST(:user_id AS uuid),
                    '00000000-0000-0000-0000-000000000000'::uuid,
                    'authenticated',
                    'authenticated',
                    :email,
                    :encrypted,
                    now(),
                    '{"provider":"email","providers":["email"]}'::jsonb,
                    jsonb_build_object('full_name', :full_name),
                    now(),
                    now(),
                    '',
                    '',
                    '',
                    ''
                )
                """
            ),
            {
                "user_id": user_id,
                "email": DEV_USER_EMAIL,
                "encrypted": encrypted,
                "full_name": DEV_USER_NAME,
            },
        )

        identity_exists = db.execute(
            text(
                "SELECT 1 FROM auth.identities "
                "WHERE user_id = CAST(:user_id AS uuid) AND provider = 'email' LIMIT 1"
            ),
            {"user_id": user_id},
        ).first()
        if not identity_exists:
            db.execute(
                text(
                    """
                    INSERT INTO auth.identities (
                        id,
                        user_id,
                        identity_data,
                        provider,
                        provider_id,
                        last_sign_in_at,
                        created_at,
                        updated_at
                    )
                    VALUES (
                        gen_random_uuid(),
                        CAST(:user_id AS uuid),
                        jsonb_build_object('sub', :user_id, 'email', :email),
                        'email',
                        :user_id,
                        now(),
                        now(),
                        now()
                    )
                    """
                ),
                {"user_id": user_id, "email": DEV_USER_EMAIL},
            )

        db.flush()
        logger.info("[Auth] Seeded Supabase auth user for local dev (%s)", DEV_USER_EMAIL)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("[Auth] Failed to seed dev auth user")
        raise HTTPException(
            status_code=500,
            detail=(
                "Could not provision local dev auth user in Supabase. "
                "Run: cd apps/api && PYTHONPATH=. python scripts/ensure_dev_local_user.py "
                f"({exc})"
            ),
        ) from exc


def ensure_dev_profile(db: Session) -> Profile:
    """Get or create the local dev admin profile + organization."""
    _apply_dev_db_context(db)

    profile = db.query(Profile).filter(Profile.id == DEV_USER_ID).first()
    if profile:
        changed = False
        if profile.role != org_creator_role():
            profile.role = org_creator_role()
            changed = True
        if profile.full_name != DEV_USER_NAME:
            profile.full_name = DEV_USER_NAME
            changed = True
        if changed:
            db.flush()
            db.refresh(profile)
        return profile

    ensure_dev_auth_user(db)

    org = db.query(Organization).filter(Organization.id == DEV_ORG_ID).first()
    if not org:
        org = Organization(
            id=DEV_ORG_ID,
            name=DEV_ORG_NAME,
            industry="software",
            hatch_enabled=True,
        )
        db.add(org)
        db.flush()

    db.execute(
        text(
            """
            INSERT INTO profiles (
                id, email, full_name, organization_id, role,
                onboarding_completed, account_type, created_at, updated_at
            )
            VALUES (
                CAST(:id AS uuid), :email, :full_name, CAST(:org_id AS uuid), :role,
                true, 'company', now(), now()
            )
            ON CONFLICT (id) DO UPDATE SET
                email = EXCLUDED.email,
                full_name = EXCLUDED.full_name,
                organization_id = EXCLUDED.organization_id,
                role = EXCLUDED.role,
                onboarding_completed = EXCLUDED.onboarding_completed,
                account_type = EXCLUDED.account_type,
                updated_at = now()
            """
        ),
        {
            "id": str(DEV_USER_ID),
            "email": DEV_USER_EMAIL,
            "full_name": DEV_USER_NAME,
            "org_id": str(DEV_ORG_ID),
            "role": org_creator_role(),
        },
    )
    db.flush()
    profile = db.query(Profile).filter(Profile.id == DEV_USER_ID).first()
    if not profile:
        raise HTTPException(status_code=500, detail="Dev profile upsert failed")
    logger.info("[Auth] Ensured local dev profile %s", DEV_USER_ID)
    return profile


def ensure_dev_salesrep_profile(db: Session) -> Profile:
    """Get or create the local dev salesrep profile (same org as dev admin)."""
    _apply_dev_db_context(db, DEV_SALESREP_USER_ID)

    profile = db.query(Profile).filter(Profile.id == DEV_SALESREP_USER_ID).first()
    if profile:
        changed = False
        if profile.role != "salesrep":
            profile.role = "salesrep"
            changed = True
        if profile.organization_id != DEV_ORG_ID:
            profile.organization_id = DEV_ORG_ID
            changed = True
        if changed:
            db.flush()
            db.refresh(profile)
        return profile

    ensure_dev_profile(db)

    db.execute(
        text(
            """
            INSERT INTO profiles (
                id, email, full_name, organization_id, role,
                onboarding_completed, account_type, created_at, updated_at
            )
            VALUES (
                CAST(:id AS uuid), :email, :full_name, CAST(:org_id AS uuid), 'salesrep',
                true, 'company', now(), now()
            )
            ON CONFLICT (id) DO UPDATE SET
                email = EXCLUDED.email,
                full_name = EXCLUDED.full_name,
                organization_id = EXCLUDED.organization_id,
                role = 'salesrep',
                onboarding_completed = true,
                account_type = 'company',
                updated_at = now()
            """
        ),
        {
            "id": str(DEV_SALESREP_USER_ID),
            "email": DEV_SALESREP_EMAIL,
            "full_name": DEV_SALESREP_NAME,
            "org_id": str(DEV_ORG_ID),
        },
    )
    db.flush()
    profile = db.query(Profile).filter(Profile.id == DEV_SALESREP_USER_ID).first()
    if not profile:
        raise HTTPException(status_code=500, detail="Dev salesrep profile upsert failed")
    logger.info("[Auth] Ensured local dev salesrep profile %s", DEV_SALESREP_USER_ID)
    return profile


def profile_for_user(db: Session, user_id: uuid.UUID) -> Profile:
    """Load profile, auto-provisioning the local dev admin when needed."""
    if user_id in (DEV_USER_ID, DEV_SALESREP_USER_ID):
        _apply_dev_db_context(db, user_id)
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if profile:
        return profile
    if user_id == DEV_USER_ID:
        return ensure_dev_profile(db)
    if user_id == DEV_SALESREP_USER_ID:
        return ensure_dev_salesrep_profile(db)
    raise HTTPException(status_code=404, detail="Profile not found")


def dev_user_from_token(token: str) -> Optional["JWTUser"]:
    """Return a lightweight dev user when token matches, else None."""
    if not dev_auth_enabled():
        return None
    from .routes import JWTUser

    if token == DEV_SALESREP_TOKEN:
        return JWTUser(
            id=str(DEV_SALESREP_USER_ID),
            email=DEV_SALESREP_EMAIL,
            full_name=DEV_SALESREP_NAME,
        )
    if token == DEV_AUTH_TOKEN:
        return JWTUser(id=str(DEV_USER_ID), email=DEV_USER_EMAIL, full_name=DEV_USER_NAME)
    return None
