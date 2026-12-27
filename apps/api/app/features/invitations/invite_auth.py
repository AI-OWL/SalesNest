"""
Provision Supabase auth accounts when admins invite new teammates by email.
"""

from __future__ import annotations

import logging
import re
import secrets
import string
from dataclasses import dataclass
from typing import Optional, Tuple
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_supabase_admin
from app.models import Profile

logger = logging.getLogger(__name__)

# Exclude & so HTML email clients never mangle copied passwords.
_PASSWORD_SPECIAL = "!@#$%*"


def generate_temporary_password(length: int = 14) -> str:
    """Generate a one-time password that satisfies common complexity rules."""
    upper = string.ascii_uppercase
    lower = string.ascii_lowercase
    digits = string.digits
    pool = upper + lower + digits + _PASSWORD_SPECIAL
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(_PASSWORD_SPECIAL),
    ]
    chars.extend(secrets.choice(pool) for _ in range(max(length, 8) - len(chars)))
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


@dataclass
class AuthUserSnapshot:
    user_id: str
    last_sign_in_at: Optional[str]
    must_change_password: bool


def _lookup_auth_user(db: Session, email_norm: str) -> Optional[AuthUserSnapshot]:
    """Return auth.users row for this email when Supabase SQL is available."""
    if not email_norm or settings.DB_MODE != "supabase":
        return None
    try:
        row = db.execute(
            text(
                """
                SELECT
                    id::text,
                    last_sign_in_at,
                    COALESCE(
                        (raw_user_meta_data->>'must_change_password')::boolean,
                        false
                    ) AS must_change_password
                FROM auth.users
                WHERE LOWER(TRIM(COALESCE(email, ''))) = :email
                LIMIT 1
                """
            ),
            {"email": email_norm},
        ).fetchone()
        if row is None:
            return None
        return AuthUserSnapshot(
            user_id=str(row[0]),
            last_sign_in_at=str(row[1]) if row[1] is not None else None,
            must_change_password=bool(row[2]),
        )
    except Exception as exc:
        logger.debug("auth.users lookup failed (non-fatal): %s", exc)
        return None


def auth_user_exists(db: Session, email_norm: str) -> bool:
    """True when an auth login already exists for this email."""
    return _lookup_auth_user(db, email_norm) is not None


_DIGIT_RE = re.compile(r"\d+")
_NAME_RE = re.compile(r"^[A-Za-z][A-Za-z .'\-]{0,79}$")


def clean_person_name(value: str) -> str:
    """Drop digits and collapse whitespace so greetings stay a person's name."""
    text = _DIGIT_RE.sub("", value or "")
    text = re.sub(r"\s+", " ", text).strip(" .-'")
    return text


def validate_person_name(value: str, label: str) -> str:
    raw = (value or "").strip()
    if any(ch.isdigit() for ch in raw):
        raise ValueError(f"{label} cannot contain numbers")
    cleaned = clean_person_name(raw)
    if not cleaned or not _NAME_RE.match(cleaned):
        raise ValueError(f"{label} is required")
    return cleaned


def compose_full_name(first_name: str, last_name: str) -> str:
    first = clean_person_name(first_name)
    last = clean_person_name(last_name)
    return " ".join(part for part in (first, last) if part)


def _display_name_from_email(email_norm: str) -> str:
    local = (email_norm.split("@")[0] or "team member").strip()
    cleaned = local.replace(".", " ").replace("_", " ").replace("-", " ")
    cleaned = clean_person_name(cleaned)
    return cleaned.title() or "Team member"


def names_from_profile(profile: Profile) -> tuple[str, str]:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    first = clean_person_name(str(od.get("first_name") or ""))
    last = clean_person_name(str(od.get("last_name") or ""))
    if first and last:
        return first, last
    parts = clean_person_name(profile.full_name or "").split()
    if len(parts) >= 2:
        return parts[0], " ".join(parts[1:])
    if parts:
        return parts[0], ""
    return "", ""


def sync_invitee_profile_identity(
    profile: Profile,
    *,
    invite_email: Optional[str] = None,
    jwt_email: Optional[str] = None,
    jwt_full_name: Optional[str] = None,
    first_name: Optional[str] = None,
    last_name: Optional[str] = None,
) -> None:
    """Align profile email and display name when a user accepts a team invitation."""
    invite_norm = (invite_email or "").strip().lower()
    jwt_norm = (jwt_email or profile.email or "").strip().lower()
    oauth_name = clean_person_name(jwt_full_name or "")

    if jwt_norm and not (profile.email or "").strip():
        profile.email = jwt_norm
    elif invite_norm and not (profile.email or "").strip():
        profile.email = invite_norm

    stored_first, stored_last = names_from_profile(profile)
    invited_name = compose_full_name(first_name or stored_first, last_name or stored_last)
    existing = clean_person_name(profile.full_name or "")
    resolved: Optional[str] = None
    if invited_name and " " in invited_name:
        resolved = invited_name
    elif existing and " " in existing:
        resolved = existing
    elif oauth_name and "@" not in (jwt_full_name or "") and " " in oauth_name:
        resolved = oauth_name
    elif existing:
        resolved = existing
    elif invite_norm:
        resolved = _display_name_from_email(invite_norm)
    elif jwt_norm:
        resolved = _display_name_from_email(jwt_norm)

    if resolved:
        profile.full_name = resolved[:500]
        od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
        parts = resolved.split()
        if parts:
            od["first_name"] = parts[0]
        if len(parts) > 1:
            od["last_name"] = " ".join(parts[1:])
        profile.onboarding_data = od


def repair_profile_display_name(profile: Profile) -> None:
    """Persist a digit-free first + last name when the profile already has one."""
    first, last = names_from_profile(profile)
    if first and last:
        resolved = compose_full_name(first, last)
    else:
        resolved = clean_person_name(profile.full_name or "")
    if not resolved:
        return
    if (profile.full_name or "") != resolved:
        profile.full_name = resolved[:500]
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    parts = resolved.split()
    changed = False
    if parts and od.get("first_name") != parts[0]:
        od["first_name"] = parts[0]
        changed = True
    if len(parts) > 1:
        last_name = " ".join(parts[1:])
        if od.get("last_name") != last_name:
            od["last_name"] = last_name
            changed = True
    if changed:
        profile.onboarding_data = od


def _profile_must_change_password(db: Session, user_id: str) -> bool:
    try:
        uid = UUID(user_id)
    except ValueError:
        return False
    row = db.query(Profile).filter(Profile.id == uid).first()
    if row is None:
        return False
    od = row.onboarding_data if isinstance(row.onboarding_data, dict) else {}
    return bool(od.get("must_change_password"))


def _set_must_change_password(
    db: Session,
    user_id: str,
    role: str,
    email_norm: str,
    full_name: Optional[str] = None,
) -> None:
    from app.features.auth.role_model import normalize_role

    uid = UUID(user_id)
    full_name = clean_person_name(full_name or "") or _display_name_from_email(email_norm)
    is_rep = normalize_role(role) == "salesrep"
    invite_onboarding: dict = {"must_change_password": True}
    parts = full_name.split()
    if parts:
        invite_onboarding["first_name"] = parts[0]
    if len(parts) > 1:
        invite_onboarding["last_name"] = " ".join(parts[1:])
    if is_rep:
        # Reps invited into an existing org never complete admin/team onboarding.
        invite_onboarding["rep_workspace_integrations_completed"] = True
    existing = db.query(Profile).filter(Profile.id == uid).first()
    if not existing:
        db.add(
            Profile(
                id=uid,
                email=email_norm,
                full_name=full_name,
                role=role,
                organization_id=None,
                onboarding_completed=is_rep,
                onboarding_data=invite_onboarding,
            )
        )
    else:
        if not (existing.email or "").strip():
            existing.email = email_norm
        existing_name = clean_person_name(existing.full_name or "")
        if full_name and (" " in full_name or not existing_name):
            existing.full_name = full_name
        od = dict(existing.onboarding_data) if isinstance(existing.onboarding_data, dict) else {}
        od["must_change_password"] = True
        if invite_onboarding.get("first_name"):
            od["first_name"] = invite_onboarding["first_name"]
        if invite_onboarding.get("last_name"):
            od["last_name"] = invite_onboarding["last_name"]
        if is_rep:
            existing.onboarding_completed = True
            od["rep_workspace_integrations_completed"] = True
        existing.onboarding_data = od
    db.flush()


def _reset_auth_password(
    db: Session,
    user_id: str,
    email_norm: str,
    role: str,
    temp_password: str,
    full_name: Optional[str] = None,
) -> bool:
    supabase_admin = get_supabase_admin()
    if not supabase_admin:
        logger.info("Invite password reset skipped (no Supabase admin) for %s", email_norm)
        return False

    try:
        user_resp = supabase_admin.auth.admin.get_user_by_id(user_id)
        meta = dict(getattr(user_resp.user, "user_metadata", None) or {})
        meta["must_change_password"] = True
        chosen = clean_person_name(full_name or "") or clean_person_name(
            str(meta.get("full_name") or "")
        )
        meta["full_name"] = chosen or _display_name_from_email(email_norm)
        supabase_admin.auth.admin.update_user_by_id(
            user_id,
            {
                "password": temp_password,
                "email_confirm": True,
                "user_metadata": meta,
            },
        )
    except Exception as exc:
        logger.exception("Failed to reset invite password for %s: %s", email_norm, exc)
        return False

    try:
        _set_must_change_password(db, user_id, role, email_norm, full_name=full_name)
    except Exception as exc:
        logger.exception(
            "Profile sync after invite password reset failed for %s: %s", email_norm, exc
        )

    logger.info("Reset temporary invite password for %s", email_norm)
    return True


def _should_issue_fresh_invite_password(snapshot: AuthUserSnapshot, db: Session) -> bool:
    """Re-send a temp password when the invitee has never finished first login."""
    if snapshot.must_change_password:
        return True
    if _profile_must_change_password(db, snapshot.user_id):
        return True
    return snapshot.last_sign_in_at is None


def provision_invited_auth_user(
    db: Session,
    email_norm: str,
    role: str,
    full_name: Optional[str] = None,
) -> Tuple[Optional[str], Optional[str]]:
    """
    Create or refresh a Supabase user with a temporary password for an invitee.

    Returns (user_id, temporary_password). When the account already exists and
    the user has completed first login, returns (None, None).
    """
    supabase_admin = get_supabase_admin()
    if not supabase_admin:
        logger.warning(
            "Invite auth provisioning skipped (no Supabase admin) for %s — "
            "check SUPABASE_SERVICE_ROLE_KEY",
            email_norm,
        )
        return None, None

    snapshot = _lookup_auth_user(db, email_norm)
    temp_password = generate_temporary_password()
    full_name = clean_person_name(full_name or "") or _display_name_from_email(email_norm)

    if snapshot is not None:
        if not _should_issue_fresh_invite_password(snapshot, db):
            logger.info(
                "Invite auth provisioning skipped (existing active account) for %s",
                email_norm,
            )
            return None, None
        if _reset_auth_password(
            db, snapshot.user_id, email_norm, role, temp_password, full_name=full_name
        ):
            return snapshot.user_id, temp_password
        return None, None

    try:
        result = supabase_admin.auth.admin.create_user(
            {
                "email": email_norm,
                "password": temp_password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": full_name,
                    "must_change_password": True,
                },
            }
        )
        user_id = str(result.user.id)
    except Exception as exc:
        err = str(exc).lower()
        if "already" in err or "registered" in err or "duplicate" in err:
            # Race or stale cache — try one password reset if we can resolve the user now.
            snapshot = _lookup_auth_user(db, email_norm)
            if snapshot and _reset_auth_password(
                db, snapshot.user_id, email_norm, role, temp_password, full_name=full_name
            ):
                return snapshot.user_id, temp_password
            return None, None
        logger.exception("Failed to provision auth user for invite %s: %s", email_norm, exc)
        return None, None

    try:
        _set_must_change_password(db, user_id, role, email_norm, full_name=full_name)
    except Exception as exc:
        logger.exception("Profile sync after invite provision failed for %s: %s", email_norm, exc)

    logger.info("Provisioned auth account for invited user %s", email_norm)
    return user_id, temp_password
