"""
Local development auth — accepts the frontend `dev-token` bearer when DEBUG is enabled.

The web client uses this in NEXT_PUBLIC_AUTH_MODE=local (or when Supabase env is missing).
"""

from __future__ import annotations

import logging
import uuid
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.models.organizations import Organization
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

DEV_AUTH_TOKEN = "dev-token"
DEV_USER_ID = uuid.UUID("00000000-0000-0000-0000-000000000001")
DEV_ORG_ID = uuid.UUID("00000000-0000-0000-0000-000000000002")
DEV_USER_EMAIL = "dev@localhost"
DEV_USER_NAME = "Dev Owner"
DEV_ORG_NAME = "Dev Workspace"


def dev_auth_enabled() -> bool:
    """True when the API may accept the static local dev bearer token."""
    return bool(settings.DEBUG)


def is_dev_auth_token(token: str) -> bool:
    return dev_auth_enabled() and token == DEV_AUTH_TOKEN


def ensure_dev_profile(db: Session) -> Profile:
    """Get or create the local dev owner profile + organization."""
    profile = db.query(Profile).filter(Profile.id == DEV_USER_ID).first()
    if profile:
        return profile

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

    profile = Profile(
        id=DEV_USER_ID,
        email=DEV_USER_EMAIL,
        full_name=DEV_USER_NAME,
        organization_id=DEV_ORG_ID,
        role="owner",
        onboarding_completed=True,
        account_type="company",
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    logger.info("[Auth] Created local dev profile %s", DEV_USER_ID)
    return profile


def profile_for_user(db: Session, user_id: uuid.UUID) -> Profile:
    """Load profile, auto-provisioning the local dev owner when needed."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if profile:
        return profile
    if user_id == DEV_USER_ID:
        return ensure_dev_profile(db)
    raise HTTPException(status_code=404, detail="Profile not found")


def dev_user_from_token(token: str) -> Optional["JWTUser"]:
    """Return a lightweight dev user when token matches, else None."""
    if not is_dev_auth_token(token):
        return None
    from .routes import JWTUser

    return JWTUser(id=str(DEV_USER_ID), email=DEV_USER_EMAIL, full_name=DEV_USER_NAME)
