"""
Team Invitations - Service Layer (Business Logic)
"""

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.config import settings
from app.features.auth.context import AuthContext
from app.features.auth.role_model import is_owner_role
from app.models import Organization, Profile, RepPersonalSetup, TeamInvitation
from app.models.team_invite_links import TeamInviteLink
from app.services.email_service import _inviter_title_label, send_invite_email

from .invite_auth import (
    auth_user_exists,
    compose_full_name,
    provision_invited_auth_user,
    repair_profile_display_name,
    sync_invitee_profile_identity,
    validate_person_name,
)

logger = logging.getLogger(__name__)

# Plan caps used by invite paywall. Purchased seat_quantity on the billing
# account wins when the org has an active subscription (see billing.entitlements).
PLAN_LIMITS = {
    "none": 3,
    "free": 3,
    "starter": 3,
    "growth": 3,
    "pro": 3,
    "enterprise": 3,
}

INVITE_EXPIRY_DAYS = 7
# Supabase signup / invite provisioning placeholder — not a real customer workspace.
ONBOARDING_PLACEHOLDER_ORG_ID = UUID("a0000000-0000-0000-0000-000000000001")
ROLE_ALIASES = {
    "rep": "salesrep",
    "salesrep": "salesrep",
    "sales_rep": "salesrep",
    "sales-rep": "salesrep",
    "learner": "salesrep",
    "manager": "admin",
    "admin": "admin",
    "owner": "admin",
    "superadmin": "admin",
}


def resolve_invite_org_id(db: Session, auth: AuthContext, requested: Optional[UUID]) -> UUID:
    """Invite into the caller's org, or a child dealership if the caller is the group owner."""
    if requested is None:
        if not auth.org_id:
            raise ValueError("No organization on this account")
        return auth.org_id
    if str(requested) == str(auth.org_id):
        return requested
    if not is_owner_role(auth.role):
        raise PermissionError("Only owners can invite into another location")
    from app.features.owner_portfolio.tenancy import is_unit_in_group, list_child_dealerships

    group_id = auth.home_org_id or auth.org_id
    profile_home = getattr(auth.profile, "organization_id", None) or group_id
    homes = [h for h in (profile_home, group_id, auth.org_id) if h]
    for home in homes:
        if is_unit_in_group(db, home, requested) or str(home) == str(requested):
            return requested
        org = db.query(Organization).filter(Organization.id == home).first()
        if org and org.parent_id and is_unit_in_group(db, org.parent_id, requested):
            return requested
        for child in list_child_dealerships(db, home):
            if str(child.id) == str(requested):
                return requested
    raise PermissionError("That location is not in your group")


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _is_expired(expires_at: Optional[datetime]) -> bool:
    if not expires_at:
        return False
    exp = expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    return exp < _now_utc()


def sync_expired_invitations(
    db: Session,
    *,
    org_id: Optional[UUID] = None,
    invited_by_id: Optional[UUID] = None,
) -> int:
    """Mark pending email invitations as expired once past ``expires_at``."""
    query = db.query(TeamInvitation).filter(TeamInvitation.status == "pending")
    if org_id is not None:
        query = query.filter(TeamInvitation.organization_id == org_id)
    if invited_by_id is not None:
        query = query.filter(TeamInvitation.invited_by_id == invited_by_id)

    inviter_counts: dict[UUID, int] = {}
    updated = 0
    for invitation in query.all():
        if _is_expired(invitation.expires_at):
            invitation.status = "expired"
            updated += 1
            inviter = invitation.invited_by_id
            if inviter is not None:
                inviter_counts[inviter] = inviter_counts.get(inviter, 0) + 1
    if updated:
        db.flush()
        try:
            from app.bootstrap_paths import ensure_hatch_importable

            ensure_hatch_importable()
            from hatch.notifications.admin_inbox import on_invitations_expired_sync

            on_invitations_expired_sync(db, inviter_counts=inviter_counts)
        except Exception as e:
            logger.debug("Expired invite admin notify failed (non-fatal): %s", e)
    return updated


def is_invite_pending(invitation: TeamInvitation) -> bool:
    """True when an invitation is still actionable (not time-expired)."""
    return invitation.status == "pending" and not _is_expired(invitation.expires_at)


def generate_invite_token() -> str:
    return secrets.token_urlsafe(32)


def normalize_invite_role(role: Optional[str]) -> str:
    normalized = (role or "salesrep").strip().lower()
    return ROLE_ALIASES.get(normalized, "salesrep")


def _skip_onboarding_for_invited_salesrep(profile: Profile) -> None:
    """Invited sales reps never run product/team onboarding — only admins/owners do.

    Marks the profile complete so incomplete-onboarding gates cannot send them to
    `/onboarding`. Workspace-tools connect stays optional (not forced).
    """
    profile.onboarding_completed = True
    profile.account_type = profile.account_type or "team"
    profile.onboarding_path = profile.onboarding_path or "team"
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    od["rep_workspace_integrations_completed"] = True
    profile.onboarding_data = od


def _maybe_notify_admin_invite_accepted(
    db: Session, invitation: TeamInvitation, rep_profile: Profile
) -> None:
    if invitation.status != "accepted":
        return
    try:
        from app.bootstrap_paths import ensure_hatch_importable

        ensure_hatch_importable()
        from hatch.notifications.admin_inbox import notify_admin_invite_accepted

        notify_admin_invite_accepted(db, invitation=invitation, rep_profile=rep_profile)
    except Exception as e:
        logger.debug("Admin invite accepted notify failed (non-fatal): %s", e)


def _find_org_member_by_invite_email(
    db: Session, org_id: UUID, email_norm: str
) -> Optional[Profile]:
    """
    Find a profile in the org whose login/invite email matches.

    Google OAuth often leaves profiles.email empty or stale; Supabase login email lives on auth.users.
    """
    if not email_norm:
        return None

    by_profile_email = (
        db.query(Profile)
        .filter(
            Profile.organization_id == org_id,
            func.lower(func.trim(Profile.email)) == email_norm,
        )
        .first()
    )
    if by_profile_email:
        return by_profile_email

    if settings.DB_MODE != "supabase":
        return None

    try:
        row = db.execute(
            text(
                """
                SELECT p.id
                FROM profiles p
                INNER JOIN auth.users u ON u.id = p.id
                WHERE p.organization_id = CAST(:org_id AS uuid)
                  AND LOWER(TRIM(COALESCE(u.email, ''))) = :em
                LIMIT 1
                """
            ),
            {"org_id": str(org_id), "em": email_norm},
        ).fetchone()
        if row and row[0]:
            return db.query(Profile).filter(Profile.id == row[0]).first()
    except Exception as e:
        logger.debug("Invite lookup via auth.users failed (non-fatal): %s", e)
    return None


def _find_invitee_profile_by_email(db: Session, email_norm: str) -> Optional[Profile]:
    """
    Find the profile for an invite email even when the user has not joined the org yet.

    Invited reps provisioned with a temporary password can log in before POST /accept,
    so their profile may have organization_id=NULL while the invitation is still pending.
    """
    if not email_norm:
        return None

    by_profile_email = (
        db.query(Profile)
        .filter(func.lower(func.trim(Profile.email)) == email_norm)
        .order_by(Profile.created_at.desc())
        .first()
    )
    if by_profile_email:
        return by_profile_email

    if settings.DB_MODE != "supabase":
        return None

    try:
        row = db.execute(
            text(
                """
                SELECT p.id
                FROM profiles p
                INNER JOIN auth.users u ON u.id = p.id
                WHERE LOWER(TRIM(COALESCE(u.email, ''))) = :em
                LIMIT 1
                """
            ),
            {"em": email_norm},
        ).fetchone()
        if row and row[0]:
            return db.query(Profile).filter(Profile.id == row[0]).first()
    except Exception as e:
        logger.debug("Invitee profile lookup via auth.users failed (non-fatal): %s", e)
    return None


def reattach_accepted_invite_members(db: Session, org_id: UUID) -> int:
    """Put accepted invitees back on the workspace roster when their profile lost the org.

    Skips people who already belong to a different real workspace.
    """
    accepted = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.status == "accepted",
            TeamInvitation.accepted_by_id.isnot(None),
        )
        .all()
    )
    updated = 0
    for invitation in accepted:
        profile = db.query(Profile).filter(Profile.id == invitation.accepted_by_id).first()
        if not profile or profile.organization_id == org_id:
            continue
        if profile.organization_id and profile.organization_id != ONBOARDING_PLACEHOLDER_ORG_ID:
            continue
        profile.organization_id = org_id
        if not (profile.role or "").strip():
            profile.role = normalize_invite_role(invitation.role or "salesrep")
        profile.account_type = profile.account_type or "team"
        profile.onboarding_path = profile.onboarding_path or "team"
        updated += 1
    if updated:
        db.flush()
    return updated


def sync_pending_invites_for_joined_members(db: Session, org_id: UUID) -> int:
    """Mark pending email invites accepted when the invitee already has a login profile."""
    pending_count = (
        db.query(TeamInvitation.id)
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.status == "pending",
            TeamInvitation.invite_type == "email",
        )
        .count()
    )
    if pending_count == 0:
        return 0

    pending = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.status == "pending",
            TeamInvitation.invite_type == "email",
        )
        .all()
    )
    updated = 0
    for inv in pending:
        if not is_invite_pending(inv):
            continue
        em = (inv.email or "").strip().lower()
        member = _find_invitee_profile_by_email(db, em)
        if not member:
            continue
        if (
            member.organization_id
            and member.organization_id != org_id
            and member.organization_id != ONBOARDING_PLACEHOLDER_ORG_ID
        ):
            continue
        result = accept_invitation(
            db,
            inv.invite_token,
            member.id,
            jwt_email=em,
            suppress_side_effects=True,
        )
        if result.get("success"):
            updated += 1
    if updated:
        db.flush()
    return updated


def auto_accept_pending_email_invite_for_user(
    db: Session,
    profile_id: UUID,
    jwt_email: Optional[str] = None,
    jwt_full_name: Optional[str] = None,
) -> bool:
    """
    Accept the newest pending email invite for this user on login/profile fetch.

    Invited reps often sign in with the emailed temporary password instead of opening
    the invite link, which skips POST /invitations/accept/{token}.
    """
    profile = db.query(Profile).filter(Profile.id == profile_id).first()
    if not profile:
        return False

    email = (jwt_email or profile.email or "").strip().lower()
    invitation = find_pending_invite_for_email(db, email)
    if not invitation:
        return False

    if profile.organization_id == invitation.organization_id and invitation.status == "accepted":
        return False

    if (
        profile.organization_id
        and profile.organization_id != invitation.organization_id
        and profile.organization_id != ONBOARDING_PLACEHOLDER_ORG_ID
    ):
        return False

    result = accept_invitation(
        db,
        invitation.invite_token,
        profile_id,
        jwt_email=jwt_email or email or None,
        jwt_full_name=jwt_full_name,
        suppress_side_effects=True,
    )
    return bool(result.get("success"))


def _apply_invite_role(profile: Profile, invite_role: str) -> None:
    """Never demote an owner or admin when a sales-rep invite is accepted."""
    from app.features.auth.role_model import normalize_role

    current = normalize_role(profile.role)
    incoming = normalize_role(invite_role)
    if current in {"owner", "admin", "salesnest-admin"} and incoming == "salesrep":
        return
    profile.role = incoming


def repair_workspace_admin_access(db: Session, profile: Profile) -> None:
    """Restore admin dashboard access for the workspace creator or a workspace with no admin."""
    from app.features.auth.role_model import is_admin_role, normalize_role

    if is_admin_role(profile.role) or normalize_role(profile.role) in {"owner", "salesnest-admin"}:
        return
    if normalize_role(profile.role) != "salesrep":
        return
    if not profile.organization_id or not profile.onboarding_completed:
        return

    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    created_workspace = (profile.onboarding_path or "") == "team" and bool(
        od.get("organization_display_name") or od.get("team_size")
    )
    if created_workspace:
        profile.role = "admin"
        db.flush()
        return

    if od.get("rep_workspace_integrations_completed"):
        return

    admin_count = (
        db.query(Profile)
        .filter(
            Profile.organization_id == profile.organization_id,
            Profile.role.in_(["admin", "owner", "manager", "superadmin"]),
        )
        .count()
    )
    if admin_count == 0:
        from app.features.auth.store_access import has_external_admin

        if has_external_admin(db, profile.organization_id):
            return
        profile.role = "admin"
        db.flush()


def repair_logged_in_profile(db: Session, profile: Profile) -> None:
    repair_profile_display_name(profile)
    repair_workspace_admin_access(db, profile)
    db.flush()


def _stamp_invitee_name(db: Session, email_norm: str, first_name: str, last_name: str) -> str:
    full_name = compose_full_name(first_name, last_name)
    profile = _find_invitee_profile_by_email(db, email_norm)
    if profile is None or not full_name:
        return full_name
    profile.full_name = full_name[:500]
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    od["first_name"] = first_name
    od["last_name"] = last_name
    profile.onboarding_data = od
    db.flush()
    return full_name


def create_email_invitation(
    db: Session,
    org_id: UUID,
    invited_by_id: UUID,
    email: str,
    role: str,
    first_name: Optional[str] = None,
    last_name: Optional[str] = None,
) -> TeamInvitation:
    """Create or refresh a pending email invitation for this org + email."""
    email_norm = (email or "").strip().lower()
    if not email_norm:
        raise ValueError("Email is required")
    invited_first = ""
    invited_last = ""
    if first_name or last_name:
        invited_first = validate_person_name(first_name or "", "First name")
        invited_last = validate_person_name(last_name or "", "Last name")

    if _find_org_member_by_invite_email(db, org_id, email_norm):
        raise ValueError("This email already belongs to a member of your organization.")

    existing = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == org_id,
            func.lower(TeamInvitation.email) == email_norm,
            TeamInvitation.status == "pending",
        )
        .first()
    )
    role_normalized = normalize_invite_role(role)

    if existing:
        existing.invite_token = generate_invite_token()
        existing.email = email_norm
        existing.invited_by_id = invited_by_id
        existing.role = role_normalized
        existing.expires_at = _now_utc() + timedelta(days=INVITE_EXPIRY_DAYS)
        db.flush()
        invitation = existing
    else:
        invitation = TeamInvitation(
            organization_id=org_id,
            invited_by_id=invited_by_id,
            email=email_norm,
            role=role_normalized,
            status="pending",
            invite_token=generate_invite_token(),
            invite_type="email",
            expires_at=_now_utc() + timedelta(days=INVITE_EXPIRY_DAYS),
        )
        db.add(invitation)
        db.flush()

    inviter = db.query(Profile).filter(Profile.id == invited_by_id).first()
    org = db.query(Organization).filter(Organization.id == org_id).first()
    invite_url = f"{settings.FRONTEND_URL}/invite/{invitation.invite_token}"

    invited_full_name = compose_full_name(invited_first, invited_last) or None
    _, temporary_password = provision_invited_auth_user(
        db, email_norm, role_normalized, full_name=invited_full_name
    )
    if invited_first and invited_last:
        invited_full_name = _stamp_invitee_name(db, email_norm, invited_first, invited_last)
    elif not invited_full_name:
        existing_profile = _find_invitee_profile_by_email(db, email_norm)
        if existing_profile and (existing_profile.full_name or "").strip():
            from .invite_auth import clean_person_name

            invited_full_name = clean_person_name(existing_profile.full_name) or None

    if temporary_password is None and not auth_user_exists(db, email_norm):
        raise ValueError(
            "Could not create a login for this email. "
            "Ensure SUPABASE_SERVICE_ROLE_KEY is configured on the server, then try again."
        )

    email_error = send_invite_email(
        to_email=email_norm,
        inviter_name=inviter.full_name if inviter else "Your team",
        org_name=org.name if org else "Unknown",
        invite_url=invite_url,
        role=role_normalized,
        expiry_days=INVITE_EXPIRY_DAYS,
        temporary_password=temporary_password,
        invitee_name=invited_full_name,
        inviter_title=_inviter_title_label(inviter.role if inviter else "admin"),
    )
    if email_error:
        raise ValueError(f"Email delivery failed: {email_error}")

    try:
        from hatch.notifications.rep_inbox import maybe_push_invite_received_for_email

        maybe_push_invite_received_for_email(
            db,
            invite_email=email_norm,
            organization_id=org_id,
            invitation_id=invitation.id,
            invited_by_id=invited_by_id,
            role=role_normalized,
        )
    except Exception:
        logger.exception("Failed to push invite_received notification for %s", email_norm)

    return invitation


def create_invite_link(
    db: Session,
    org_id: UUID,
    created_by_id: UUID,
    role: str,
    max_uses: Optional[int],
    expires_in_days: Optional[int],
) -> TeamInviteLink:
    """Generate a shareable invite link."""
    token = generate_invite_token()
    expires_at = None
    if expires_in_days:
        expires_at = _now_utc() + timedelta(days=expires_in_days)

    link = TeamInviteLink(
        organization_id=org_id,
        created_by_id=created_by_id,
        token=token,
        role=normalize_invite_role(role),
        max_uses=max_uses,
        expires_at=expires_at,
    )
    db.add(link)
    db.flush()
    return link


def find_pending_invite_for_email(db: Session, email: Optional[str]) -> Optional[TeamInvitation]:
    """Return the newest pending email invite for this address, if any."""
    email_norm = (email or "").strip().lower()
    if not email_norm:
        return None

    invitation = (
        db.query(TeamInvitation)
        .filter(
            func.lower(func.trim(TeamInvitation.email)) == email_norm,
            TeamInvitation.status == "pending",
            TeamInvitation.invite_type == "email",
        )
        .order_by(TeamInvitation.created_at.desc())
        .first()
    )
    if not invitation or not is_invite_pending(invitation):
        return None
    return invitation


def validate_invite_token(db: Session, token: str) -> dict:
    """Validate a token from either email invitation or invite link."""
    from sqlalchemy.orm import joinedload

    invitation = (
        db.query(TeamInvitation)
        .options(
            joinedload(TeamInvitation.organization),
            joinedload(TeamInvitation.invited_by),
        )
        .filter(TeamInvitation.invite_token == token)
        .first()
    )
    if invitation:
        if invitation.status == "accepted":
            return {"valid": False, "error": "already_accepted"}
        if invitation.status == "cancelled":
            return {"valid": False, "error": "revoked"}
        if _is_expired(invitation.expires_at):
            if invitation.status == "pending":
                invitation.status = "expired"
                db.flush()
            return {"valid": False, "error": "expired"}
        if invitation.status != "pending":
            return {"valid": False, "error": "invalid_status"}

        org = invitation.organization
        inviter = invitation.invited_by
        return {
            "valid": True,
            "type": "email",
            "organization_id": invitation.organization_id,
            "organization_name": org.name if org else None,
            "role": invitation.role,
            "email": invitation.email,
            "inviter_name": inviter.full_name if inviter else None,
        }

    link = (
        db.query(TeamInviteLink)
        .options(
            joinedload(TeamInviteLink.organization),
            joinedload(TeamInviteLink.created_by),
        )
        .filter(TeamInviteLink.token == token)
        .first()
    )
    if link:
        if not link.active:
            return {"valid": False, "error": "revoked"}
        if _is_expired(link.expires_at):
            return {"valid": False, "error": "expired"}
        if link.max_uses and link.use_count >= link.max_uses:
            return {"valid": False, "error": "max_uses_reached"}

        org = link.organization
        creator = link.created_by
        return {
            "valid": True,
            "type": "link",
            "organization_id": link.organization_id,
            "organization_name": org.name if org else None,
            "role": link.role,
            "email": None,
            "inviter_name": creator.full_name if creator else None,
        }

    return {"valid": False, "error": "not_found"}


def accept_invitation(
    db: Session,
    token: str,
    acceptor_profile_id: UUID,
    jwt_email: Optional[str] = None,
    jwt_full_name: Optional[str] = None,
    *,
    suppress_side_effects: bool = False,
) -> dict:
    """Accept an invitation and assign user to organization.

    If the user already belongs to the same org as the invite (e.g. OAuth return before
    the client could POST accept), still mark the email invitation accepted so admin
    lists show the correct status.
    """
    validation = validate_invite_token(db, token)
    if not validation["valid"]:
        return {"success": False, "message": validation.get("error", "Invalid token")}

    profile = db.query(Profile).filter(Profile.id == acceptor_profile_id).first()
    if not profile:
        return {"success": False, "message": "Profile not found"}

    match_email = (jwt_email or profile.email or "").strip().lower()
    role = normalize_invite_role(validation.get("role", "salesrep"))

    if validation["type"] == "email":
        invitation = db.query(TeamInvitation).filter(TeamInvitation.invite_token == token).first()
        if not invitation:
            return {"success": False, "message": "Invitation not found"}
        invite_email = (invitation.email or "").strip().lower()

        if match_email and invite_email and match_email != invite_email:
            return {
                "success": False,
                "message": "This invitation was sent to a different email address",
            }

        if profile.organization_id:
            if invitation.organization_id != profile.organization_id:
                if match_email and invite_email and match_email == invite_email:
                    org_id = invitation.organization_id
                    invitation.status = "accepted"
                    invitation.accepted_at = _now_utc()
                    invitation.accepted_by_id = acceptor_profile_id
                    profile.organization_id = org_id
                    _apply_invite_role(profile, role)
                    profile.account_type = profile.account_type or "team"
                    profile.onboarding_path = profile.onboarding_path or "team"
                    if profile.role == "salesrep":
                        _skip_onboarding_for_invited_salesrep(profile)
                    elif profile.role == "admin":
                        from app.features.owner_portfolio.store_dna import (
                            maybe_skip_admin_onboarding_if_store_dna_complete,
                        )

                        maybe_skip_admin_onboarding_if_store_dna_complete(db, profile)
                    sync_invitee_profile_identity(
                        profile,
                        invite_email=invite_email,
                        jwt_email=jwt_email,
                        jwt_full_name=jwt_full_name,
                    )
                    if not (profile.email or "").strip():
                        profile.email = invitation.email
                    db.flush()
                    if not suppress_side_effects:
                        _maybe_notify_admin_invite_accepted(db, invitation, profile)
                    return {
                        "success": True,
                        "profile_id": profile.id,
                        "organization_id": org_id,
                        "role": role,
                        "requires_personal_setup": False,
                        "message": "Workspace updated — invitation accepted",
                    }
                return {"success": False, "message": "Already in an organization"}
            if invitation.status == "pending":
                invitation.status = "accepted"
                invitation.accepted_at = _now_utc()
                invitation.accepted_by_id = acceptor_profile_id
                db.flush()
                if not suppress_side_effects:
                    _maybe_notify_admin_invite_accepted(db, invitation, profile)
            elif invitation.status == "accepted":
                pass
            else:
                return {"success": False, "message": "Invitation is no longer valid"}
            _apply_invite_role(profile, role)
            if profile.role == "salesrep":
                _skip_onboarding_for_invited_salesrep(profile)
            elif profile.role == "admin":
                from app.features.owner_portfolio.store_dna import (
                    maybe_skip_admin_onboarding_if_store_dna_complete,
                )

                maybe_skip_admin_onboarding_if_store_dna_complete(db, profile)
            sync_invitee_profile_identity(
                profile,
                invite_email=invite_email,
                jwt_email=jwt_email,
                jwt_full_name=jwt_full_name,
            )
            db.flush()
            return {
                "success": True,
                "profile_id": profile.id,
                "organization_id": invitation.organization_id,
                "role": role,
                "requires_personal_setup": False,
                "message": "Invitation accepted successfully",
            }

        org_id = invitation.organization_id
        invitation.status = "accepted"
        invitation.accepted_at = _now_utc()
        invitation.accepted_by_id = acceptor_profile_id

        profile.organization_id = org_id
        _apply_invite_role(profile, role)
        profile.account_type = profile.account_type or "team"
        profile.onboarding_path = profile.onboarding_path or "team"
        if profile.role == "salesrep":
            _skip_onboarding_for_invited_salesrep(profile)
        elif profile.role == "admin":
            from app.features.owner_portfolio.store_dna import (
                maybe_skip_admin_onboarding_if_store_dna_complete,
            )

            maybe_skip_admin_onboarding_if_store_dna_complete(db, profile)
        sync_invitee_profile_identity(
            profile,
            invite_email=invite_email,
            jwt_email=jwt_email,
            jwt_full_name=jwt_full_name,
        )

        db.flush()

        if not suppress_side_effects:
            _maybe_notify_admin_invite_accepted(db, invitation, profile)

            try:
                from app.services.email_service import send_welcome_email

                org = db.query(Organization).filter(Organization.id == org_id).first()
                send_welcome_email(
                    to_email=profile.email or "",
                    rep_name=profile.full_name or "",
                    org_name=org.name if org else "Unknown",
                    role=role,
                )
            except Exception as e:
                logger.debug("Welcome email failed (non-fatal): %s", e)

        return {
            "success": True,
            "profile_id": profile.id,
            "organization_id": org_id,
            "role": role,
            "requires_personal_setup": False,
            "message": "Invitation accepted successfully",
        }

    link = db.query(TeamInviteLink).filter(TeamInviteLink.token == token).first()
    if not link:
        return {"success": False, "message": "Invitation not found"}

    if profile.organization_id:
        if link.organization_id != profile.organization_id:
            return {"success": False, "message": "Already in an organization"}
        link_role = normalize_invite_role(link.role or "salesrep")
        sync_invitee_profile_identity(
            profile,
            jwt_email=jwt_email,
            jwt_full_name=jwt_full_name,
        )
        db.flush()
        return {
            "success": True,
            "profile_id": profile.id,
            "organization_id": profile.organization_id,
            "role": link_role,
            "requires_personal_setup": False,
            "message": "Already a member",
        }

    org_id = link.organization_id
    paywall = check_paywall(db, org_id)
    if paywall["requires_payment"]:
        return {
            "success": False,
            "message": paywall.get("message")
            or "This workspace has reached its seat limit. Ask an admin to upgrade or revoke invites.",
        }

    link.use_count += 1

    profile.organization_id = org_id
    _apply_invite_role(profile, role)
    profile.account_type = profile.account_type or "team"
    profile.onboarding_path = profile.onboarding_path or "team"
    if profile.role == "salesrep":
        _skip_onboarding_for_invited_salesrep(profile)
    elif profile.role == "admin":
        from app.features.owner_portfolio.store_dna import (
            maybe_skip_admin_onboarding_if_store_dna_complete,
        )

        maybe_skip_admin_onboarding_if_store_dna_complete(db, profile)
    sync_invitee_profile_identity(
        profile,
        jwt_email=jwt_email,
        jwt_full_name=jwt_full_name,
    )

    db.flush()

    try:
        from app.services.email_service import send_welcome_email

        org = db.query(Organization).filter(Organization.id == org_id).first()
        send_welcome_email(
            to_email=profile.email or "",
            rep_name=profile.full_name or "",
            org_name=org.name if org else "Unknown",
            role=role,
        )
    except Exception as e:
        logger.debug("Welcome email failed (non-fatal): %s", e)

    return {
        "success": True,
        "profile_id": profile.id,
        "organization_id": org_id,
        "role": role,
        "requires_personal_setup": False,
        "message": "Invitation accepted successfully",
    }


def check_paywall(db: Session, organization_id: UUID) -> dict:
    """Check subscription limits for team invitations."""
    from app.features.billing.entitlements import (
        plan_type_for_org,
        resolve_billing_for_org,
        seat_limit_for_org,
    )

    member_count = db.query(Profile).filter(Profile.organization_id == organization_id).count()
    pending_count = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == organization_id,
            TeamInvitation.status == "pending",
            TeamInvitation.invite_type == "email",
        )
        .count()
    )

    resolved = resolve_billing_for_org(db, organization_id)
    plan_type = plan_type_for_org(db, organization_id)
    status = "none"
    if resolved and resolved.account:
        status = resolved.account.subscription_status or "none"

    limit = seat_limit_for_org(db, organization_id)
    org = db.query(Organization).filter(Organization.id == organization_id).first()
    if org and org.team_size and org.team_size > 0:
        limit = min(limit, int(org.team_size))

    projected_count = member_count + pending_count
    requires_payment = projected_count >= limit

    message = ""
    if requires_payment:
        message = (
            f"Your seat limit is {limit} (plan and workspace size). "
            f"Active members: {member_count}, pending invites: {pending_count}. "
            "Revoke pending invites or add seats on Billing to invite more."
        )

    return {
        "requires_payment": requires_payment,
        "current_plan": plan_type,
        "subscription_status": status,
        "team_member_count": projected_count,
        "team_member_limit": limit,
        "active_member_count": member_count,
        "pending_invite_count": pending_count,
        "message": message,
    }


def save_personal_setup(
    db: Session,
    profile_id: UUID,
    personal_goals: list[str],
    focus_areas: list[str],
    desired_outcomes: list[str],
) -> dict:
    """Save or update rep personal setup."""
    profile = db.query(Profile).filter(Profile.id == profile_id).first()
    if not profile:
        return {"success": False, "message": "Profile not found"}

    setup = db.query(RepPersonalSetup).filter(RepPersonalSetup.profile_id == profile_id).first()

    if setup:
        setup.personal_goals = personal_goals
        setup.focus_areas = focus_areas
        setup.desired_outcomes = desired_outcomes
        setup.completed = True
    else:
        setup = RepPersonalSetup(
            profile_id=profile_id,
            organization_id=profile.organization_id,
            personal_goals=personal_goals,
            focus_areas=focus_areas,
            desired_outcomes=desired_outcomes,
            completed=True,
        )
        db.add(setup)

    db.flush()

    return {
        "success": True,
        "profile_id": profile_id,
        "setup_completed": True,
    }


def complete_rep_workspace_integrations_onboarding(db: Session, profile_id: UUID) -> dict:
    """Mark rep workspace integrations onboarding step complete (profile onboarding_data)."""
    profile = db.query(Profile).filter(Profile.id == profile_id).first()
    if not profile:
        return {"success": False, "message": "Profile not found"}

    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    od["rep_workspace_integrations_completed"] = True
    profile.onboarding_data = od
    db.flush()

    try:
        from app.features.workspace.notifications import notify_admins_rep_workspace_gap

        notify_admins_rep_workspace_gap(
            db,
            organization_id=profile.organization_id,
            rep_profile=profile,
            reason="onboarding",
        )
    except Exception:
        import logging

        logging.getLogger(__name__).exception(
            "Failed to notify admins about rep workspace gap profile=%s", profile_id
        )

    return {"success": True, "completed": True}
