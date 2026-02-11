"""
Team Invitations - Service Layer (Business Logic)
"""

import logging
import secrets
from datetime import datetime, timedelta
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models import (
    Organization,
    Profile,
    RepPersonalSetup,
    Subscription,
    TeamInvitation,
)
from app.models.team_invite_links import TeamInviteLink

logger = logging.getLogger(__name__)

# Plan limits for team members (including owner)
PLAN_LIMITS = {
    "free": 1,
    "pro": 5,
    "enterprise": 50,
}

FRONTEND_URL = "http://localhost:3000"


def generate_invite_token() -> str:
    return secrets.token_urlsafe(32)


def create_email_invitation(
    db: Session,
    org_id: UUID,
    invited_by_id: UUID,
    email: str,
    role: str,
    hatch_required: bool,
) -> TeamInvitation:
    """Create or replace a pending email invitation."""
    # Revoke existing pending invitation for same email/org
    existing = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.email == email,
            TeamInvitation.status == "pending",
        )
        .first()
    )
    if existing:
        existing.status = "revoked"

    token = generate_invite_token()
    invitation = TeamInvitation(
        organization_id=org_id,
        invited_by_id=invited_by_id,
        email=email,
        role=role,
        status="pending",
        invite_token=token,
        invite_type="email",
        hatch_required=hatch_required,
        expires_at=datetime.utcnow() + timedelta(days=7),
    )
    db.add(invitation)
    db.flush()

    # Log the invite email (dev mode)
    inviter = db.query(Profile).filter(Profile.id == invited_by_id).first()
    org = db.query(Organization).filter(Organization.id == org_id).first()
    _log_invite_email(
        to_email=email,
        inviter_name=inviter.full_name if inviter else "Unknown",
        org_name=org.name if org else "Unknown",
        token=token,
        role=role,
    )

    return invitation


def create_invite_link(
    db: Session,
    org_id: UUID,
    created_by_id: UUID,
    role: str,
    max_uses: Optional[int],
    expires_in_days: Optional[int],
    hatch_required: bool,
) -> TeamInviteLink:
    """Generate a shareable invite link."""
    token = generate_invite_token()
    expires_at = None
    if expires_in_days:
        expires_at = datetime.utcnow() + timedelta(days=expires_in_days)

    link = TeamInviteLink(
        organization_id=org_id,
        created_by_id=created_by_id,
        token=token,
        role=role,
        max_uses=max_uses,
        hatch_required=hatch_required,
        expires_at=expires_at,
    )
    db.add(link)
    db.flush()
    return link


def validate_invite_token(db: Session, token: str) -> dict:
    """Validate a token from either email invitation or invite link."""
    # Check email invitations first
    invitation = (
        db.query(TeamInvitation).filter(TeamInvitation.invite_token == token).first()
    )
    if invitation:
        if invitation.status == "accepted":
            return {"valid": False, "error": "already_accepted"}
        if invitation.status == "revoked":
            return {"valid": False, "error": "revoked"}
        if invitation.expires_at and invitation.expires_at < datetime.utcnow():
            return {"valid": False, "error": "expired"}
        if invitation.status != "pending":
            return {"valid": False, "error": "invalid_status"}

        org = (
            db.query(Organization)
            .filter(Organization.id == invitation.organization_id)
            .first()
        )
        inviter = (
            db.query(Profile).filter(Profile.id == invitation.invited_by_id).first()
        )
        return {
            "valid": True,
            "type": "email",
            "organization_name": org.name if org else None,
            "role": invitation.role,
            "email": invitation.email,
            "hatch_required": invitation.hatch_required,
            "inviter_name": inviter.full_name if inviter else None,
        }

    # Check invite links
    link = db.query(TeamInviteLink).filter(TeamInviteLink.token == token).first()
    if link:
        if not link.active:
            return {"valid": False, "error": "revoked"}
        if link.expires_at and link.expires_at < datetime.utcnow():
            return {"valid": False, "error": "expired"}
        if link.max_uses and link.use_count >= link.max_uses:
            return {"valid": False, "error": "max_uses_reached"}

        org = (
            db.query(Organization)
            .filter(Organization.id == link.organization_id)
            .first()
        )
        creator = db.query(Profile).filter(Profile.id == link.created_by_id).first()
        return {
            "valid": True,
            "type": "link",
            "organization_name": org.name if org else None,
            "role": link.role,
            "email": None,
            "hatch_required": link.hatch_required,
            "inviter_name": creator.full_name if creator else None,
        }

    return {"valid": False, "error": "not_found"}


def accept_invitation(db: Session, token: str, acceptor_profile_id: UUID) -> dict:
    """Accept an invitation and assign user to organization."""
    validation = validate_invite_token(db, token)
    if not validation["valid"]:
        return {"success": False, "message": validation.get("error", "Invalid token")}

    profile = db.query(Profile).filter(Profile.id == acceptor_profile_id).first()
    if not profile:
        return {"success": False, "message": "Profile not found"}

    if profile.organization_id:
        return {"success": False, "message": "Already in an organization"}

    hatch_required = validation.get("hatch_required", False)
    role = validation.get("role", "rep")

    if validation["type"] == "email":
        invitation = (
            db.query(TeamInvitation)
            .filter(TeamInvitation.invite_token == token)
            .first()
        )
        org_id = invitation.organization_id
        invitation.status = "accepted"
        invitation.accepted_at = datetime.utcnow()
        invitation.accepted_by_id = acceptor_profile_id
    else:
        link = db.query(TeamInviteLink).filter(TeamInviteLink.token == token).first()
        org_id = link.organization_id
        link.use_count += 1

    # Update profile
    profile.organization_id = org_id
    profile.role = role
    profile.hatch_required = hatch_required

    db.flush()

    requires_personal_setup = role == "rep"

    return {
        "success": True,
        "profile_id": profile.id,
        "organization_id": org_id,
        "role": role,
        "requires_personal_setup": requires_personal_setup,
        "requires_hatch": hatch_required,
        "message": "Invitation accepted successfully",
    }


def check_paywall(db: Session, organization_id: UUID) -> dict:
    """Check subscription limits for team invitations."""
    # Count current team members
    member_count = (
        db.query(Profile).filter(Profile.organization_id == organization_id).count()
    )

    # Find org owner's subscription
    owner = (
        db.query(Profile)
        .filter(
            Profile.organization_id == organization_id,
            Profile.role.in_(["owner", "admin"]),
        )
        .first()
    )

    plan_type = "free"
    status = "active"

    if owner:
        subscription = (
            db.query(Subscription).filter(Subscription.user_id == owner.id).first()
        )
        if subscription:
            plan_type = subscription.plan_type or "free"
            status = subscription.status or "active"

    limit = PLAN_LIMITS.get(plan_type, 1)
    requires_payment = member_count >= limit

    message = ""
    if requires_payment:
        message = (
            f"Your {plan_type} plan allows {limit} team member(s). Upgrade to add more."
        )

    return {
        "requires_payment": requires_payment,
        "current_plan": plan_type,
        "subscription_status": status,
        "team_member_count": member_count,
        "team_member_limit": limit,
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

    setup = (
        db.query(RepPersonalSetup)
        .filter(RepPersonalSetup.profile_id == profile_id)
        .first()
    )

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


def _log_invite_email(
    to_email: str, inviter_name: str, org_name: str, token: str, role: str
) -> None:
    """Dev mode: log invitation email to console."""
    invite_url = f"{FRONTEND_URL}/invite/{token}"
    logger.info(
        f"\n{'=' * 60}\n"
        f"INVITE EMAIL (dev mode - not actually sent)\n"
        f"To: {to_email}\n"
        f"From: {inviter_name} at {org_name}\n"
        f"Role: {role}\n"
        f"Accept URL: {invite_url}\n"
        f"{'=' * 60}"
    )
