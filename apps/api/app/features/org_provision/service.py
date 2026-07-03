"""
Provision a new organization + org-admin account (backend-only, not self-signup).

Reuses invite auth provisioning (temp password + must_change_password) and sends a
dedicated welcome email with login credentials.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from typing import Optional
from urllib.parse import quote
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.features.auth.role_model import org_creator_role
from app.features.invitations.invite_auth import (
    _display_name_from_email,
    _lookup_auth_user,
    _should_issue_fresh_invite_password,
    provision_invited_auth_user,
)
from app.models import Organization, Profile
from app.services.email_service import send_org_admin_welcome_email

logger = logging.getLogger(__name__)

# Placeholder org from Supabase signup trigger — not a real customer workspace.
_PLACEHOLDER_ORG_ID = uuid.UUID("a0000000-0000-0000-0000-000000000001")


@dataclass
class ProvisionOrgAdminResult:
    organization_id: UUID
    user_id: UUID
    email: str
    organization_name: str
    login_url: str
    temporary_password: str
    email_sent: bool
    email_error: Optional[str]


def _login_url() -> str:
    base = (settings.FRONTEND_URL or "").strip().rstrip("/")
    redirect = quote("/onboarding/team", safe="")
    return f"{base}/auth/login?redirect={redirect}" if base else f"/auth/login?redirect={redirect}"


def _assert_email_available_for_provision(db: Session, email_norm: str) -> None:
    snapshot = _lookup_auth_user(db, email_norm)
    if snapshot is not None and not _should_issue_fresh_invite_password(snapshot, db):
        raise ValueError(
            "An active account already exists for this email. "
            "Use password reset or invite flow instead."
        )

    existing = (
        db.query(Profile)
        .filter(
            func.lower(func.trim(Profile.email)) == email_norm,
            Profile.organization_id.isnot(None),
            Profile.organization_id != _PLACEHOLDER_ORG_ID,
        )
        .first()
    )
    if existing is not None:
        raise ValueError("This email is already linked to an organization.")


def _link_profile_to_org(
    db: Session,
    *,
    user_id: str,
    email_norm: str,
    org_id: UUID,
    display_name: str,
) -> Profile:
    uid = UUID(user_id)
    role = org_creator_role()
    profile = db.query(Profile).filter(Profile.id == uid).first()
    onboarding_data = {"must_change_password": True}

    if profile is None:
        profile = Profile(
            id=uid,
            email=email_norm,
            full_name=display_name,
            role=role,
            organization_id=org_id,
            account_type="team",
            onboarding_path="team",
            onboarding_completed=False,
            onboarding_data=onboarding_data,
        )
        db.add(profile)
    else:
        profile.email = email_norm
        if not (profile.full_name or "").strip():
            profile.full_name = display_name
        profile.organization_id = org_id
        profile.role = role
        profile.account_type = "team"
        profile.onboarding_path = "team"
        profile.onboarding_completed = False
        od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
        od["must_change_password"] = True
        profile.onboarding_data = od

    db.flush()
    return profile


def provision_org_admin(
    db: Session,
    *,
    email: str,
    org_name: str,
    admin_name: Optional[str] = None,
) -> ProvisionOrgAdminResult:
    """
    Create organization + admin auth account, link profile, send welcome email.

    Raises ValueError for validation / duplicate-account cases.
    """
    email_norm = (email or "").strip().lower()
    org_label = (org_name or "").strip()
    if not email_norm:
        raise ValueError("Email is required")
    if not org_label:
        raise ValueError("Organization name is required")

    _assert_email_available_for_provision(db, email_norm)

    role = org_creator_role()
    user_id, temp_password = provision_invited_auth_user(db, email_norm, role)
    if not user_id or not temp_password:
        raise ValueError(
            "Could not provision auth account (Supabase admin unavailable or email in use)."
        )

    organization = Organization(name=org_label)
    db.add(organization)
    db.flush()

    display_name = (admin_name or "").strip() or _display_name_from_email(email_norm)
    _link_profile_to_org(
        db,
        user_id=user_id,
        email_norm=email_norm,
        org_id=organization.id,
        display_name=display_name,
    )

    email_error = send_org_admin_welcome_email(
        to_email=email_norm,
        org_name=org_label,
        temporary_password=temp_password,
        recipient_name=display_name,
    )
    email_sent = email_error is None and bool((settings.RESEND_API_KEY or "").strip())

    logger.info(
        "Provisioned org admin org_id=%s user_id=%s email=%s email_sent=%s",
        organization.id,
        user_id,
        email_norm,
        email_sent,
    )

    return ProvisionOrgAdminResult(
        organization_id=organization.id,
        user_id=UUID(user_id),
        email=email_norm,
        organization_name=org_label,
        login_url=_login_url(),
        temporary_password=temp_password,
        email_sent=email_sent,
        email_error=email_error,
    )
