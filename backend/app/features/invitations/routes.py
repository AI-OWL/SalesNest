"""
Team Invitations - API Routes
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.routes import get_current_user
from app.models import Organization, Profile, TeamInvitation
from app.models.team_invite_links import TeamInviteLink

from . import service
from .schemas import (
    AcceptInvitationResponse,
    CreateInviteLinkRequest,
    InvitationListResponse,
    InvitationResponse,
    InviteLinkResponse,
    PaywallCheckResponse,
    PersonalSetupRequest,
    PersonalSetupResponse,
    SendInvitationsRequest,
    SendInvitationsResponse,
    ValidateTokenResponse,
)

logger = logging.getLogger(__name__)
router = APIRouter()

FRONTEND_URL = "http://localhost:3000"


def _get_profile_with_role(
    db: Session, user_id: str, required_roles: list[str]
) -> Profile:
    """Get profile and verify role. Raises HTTPException on failure."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    if not profile.organization_id:
        raise HTTPException(status_code=400, detail="Not part of an organization")
    if profile.role not in required_roles:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return profile


@router.post("/send", response_model=SendInvitationsResponse)
async def send_invitations(
    payload: SendInvitationsRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Send email invitations to join the organization."""
    user_id = str(current_user.id)
    profile = _get_profile_with_role(db, user_id, ["owner", "admin", "manager"])

    # Managers can only invite reps
    if profile.role == "manager" and payload.role != "rep":
        raise HTTPException(status_code=403, detail="Managers can only invite reps")

    # Check paywall
    paywall = service.check_paywall(db, profile.organization_id)
    if paywall["requires_payment"]:
        return SendInvitationsResponse(
            sent=[],
            failed=[],
            total_sent=0,
            requires_payment=True,
        )

    sent = []
    failed = []
    for email in payload.emails:
        try:
            service.create_email_invitation(
                db=db,
                org_id=profile.organization_id,
                invited_by_id=profile.id,
                email=email,
                role=payload.role,
                hatch_required=payload.hatch_required,
            )
            sent.append(email)
        except Exception as e:
            logger.error(f"Failed to send invitation to {email}: {e}")
            failed.append({"email": email, "error": str(e)})

    db.commit()

    return SendInvitationsResponse(
        sent=sent,
        failed=failed,
        total_sent=len(sent),
    )


@router.post("/create-link", response_model=InviteLinkResponse)
async def create_invite_link(
    payload: CreateInviteLinkRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate a shareable invite link."""
    user_id = str(current_user.id)
    profile = _get_profile_with_role(db, user_id, ["owner", "admin", "manager"])

    if profile.role == "manager" and payload.role != "rep":
        raise HTTPException(status_code=403, detail="Managers can only invite reps")

    link = service.create_invite_link(
        db=db,
        org_id=profile.organization_id,
        created_by_id=profile.id,
        role=payload.role,
        max_uses=payload.max_uses,
        expires_in_days=payload.expires_in_days,
        hatch_required=payload.hatch_required,
    )
    db.commit()

    return InviteLinkResponse(
        id=link.id,
        token=link.token,
        url=f"{FRONTEND_URL}/invite/{link.token}",
        role=link.role,
        max_uses=link.max_uses,
        use_count=link.use_count,
        hatch_required=link.hatch_required,
        active=link.active,
        created_at=link.created_at,
        expires_at=link.expires_at,
    )


@router.get("/list", response_model=InvitationListResponse)
async def list_invitations(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all invitations and invite links for the organization."""
    user_id = str(current_user.id)
    profile = _get_profile_with_role(db, user_id, ["owner", "admin", "manager"])

    invitations = (
        db.query(TeamInvitation)
        .filter(TeamInvitation.organization_id == profile.organization_id)
        .order_by(TeamInvitation.created_at.desc())
        .all()
    )

    links = (
        db.query(TeamInviteLink)
        .filter(TeamInviteLink.organization_id == profile.organization_id)
        .order_by(TeamInviteLink.created_at.desc())
        .all()
    )

    invitation_responses = []
    for inv in invitations:
        inviter = db.query(Profile).filter(Profile.id == inv.invited_by_id).first()
        invitation_responses.append(
            InvitationResponse(
                id=inv.id,
                email=inv.email,
                role=inv.role,
                status=inv.status,
                invite_type=inv.invite_type,
                hatch_required=inv.hatch_required,
                created_at=inv.created_at,
                expires_at=inv.expires_at,
                accepted_at=inv.accepted_at,
                inviter_name=inviter.full_name if inviter else None,
            )
        )

    link_responses = [
        InviteLinkResponse(
            id=lnk.id,
            token=lnk.token,
            url=f"{FRONTEND_URL}/invite/{lnk.token}",
            role=lnk.role,
            max_uses=lnk.max_uses,
            use_count=lnk.use_count,
            hatch_required=lnk.hatch_required,
            active=lnk.active,
            created_at=lnk.created_at,
            expires_at=lnk.expires_at,
        )
        for lnk in links
    ]

    total_pending = sum(1 for i in invitations if i.status == "pending")
    total_accepted = sum(1 for i in invitations if i.status == "accepted")

    return InvitationListResponse(
        invitations=invitation_responses,
        invite_links=link_responses,
        total_invitations=len(invitations),
        total_pending=total_pending,
        total_accepted=total_accepted,
    )


@router.post("/revoke/{invitation_id}")
async def revoke_invitation(
    invitation_id: UUID,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Revoke an email invitation or deactivate an invite link."""
    user_id = str(current_user.id)
    profile = _get_profile_with_role(db, user_id, ["owner", "admin"])

    # Try email invitation first
    invitation = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.id == invitation_id,
            TeamInvitation.organization_id == profile.organization_id,
        )
        .first()
    )
    if invitation:
        if invitation.status != "pending":
            raise HTTPException(
                status_code=400, detail="Can only revoke pending invitations"
            )
        invitation.status = "revoked"
        db.commit()
        return {"success": True, "message": "Invitation revoked"}

    # Try invite link
    link = (
        db.query(TeamInviteLink)
        .filter(
            TeamInviteLink.id == invitation_id,
            TeamInviteLink.organization_id == profile.organization_id,
        )
        .first()
    )
    if link:
        link.active = False
        db.commit()
        return {"success": True, "message": "Invite link deactivated"}

    raise HTTPException(status_code=404, detail="Invitation not found")


@router.get("/validate/{token}", response_model=ValidateTokenResponse)
async def validate_token(
    token: str,
    db: Session = Depends(get_db),
):
    """Public endpoint: validate an invite token."""
    result = service.validate_invite_token(db, token)
    return ValidateTokenResponse(**result)


@router.post("/accept/{token}", response_model=AcceptInvitationResponse)
async def accept_invitation(
    token: str,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Accept an invitation and join the organization."""
    user_id = str(current_user.id)
    result = service.accept_invitation(db, token, user_id)

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result["message"])

    db.commit()

    return AcceptInvitationResponse(
        success=True,
        profile_id=result["profile_id"],
        organization_id=result["organization_id"],
        role=result["role"],
        requires_personal_setup=result["requires_personal_setup"],
        requires_hatch=result["requires_hatch"],
        message=result["message"],
    )


@router.post("/check-paywall", response_model=PaywallCheckResponse)
async def check_paywall(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Check subscription limits for inviting team members."""
    user_id = str(current_user.id)
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile or not profile.organization_id:
        raise HTTPException(status_code=400, detail="Not part of an organization")

    result = service.check_paywall(db, profile.organization_id)
    return PaywallCheckResponse(**result)


@router.put("/personal-setup", response_model=PersonalSetupResponse)
async def save_personal_setup(
    payload: PersonalSetupRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Save rep personal setup after accepting an invitation."""
    user_id = str(current_user.id)
    result = service.save_personal_setup(
        db=db,
        profile_id=user_id,
        personal_goals=payload.personal_goals,
        focus_areas=payload.focus_areas,
        desired_outcomes=payload.desired_outcomes,
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("message", "Failed"))

    db.commit()

    return PersonalSetupResponse(**result)
