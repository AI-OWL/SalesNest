"""
Team Invitations - API Routes
"""

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.features.auth import (
    AuthContext,
    UserRole,
    get_auth_context,
    get_current_user,
    require_admin,
    require_minimum_role_ctx,
    require_org,
)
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
    PendingInviteForMeResponse,
    PersonalSetupRequest,
    PersonalSetupResponse,
    RepWorkspaceIntegrationsCompleteResponse,
    SendInvitationsRequest,
    SendInvitationsResponse,
    ValidateTokenResponse,
)

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/send", response_model=SendInvitationsResponse)
def send_invitations(
    payload: SendInvitationsRequest,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Send email invitations to join the organization."""
    requested_role = service.normalize_invite_role(payload.role)
    try:
        target_org_id = service.resolve_invite_org_id(db, auth, payload.organization_id)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Admins may invite admins or reps; endpoint already requires admin role.

    # Check paywall
    paywall = service.check_paywall(db, target_org_id)
    if paywall["requires_payment"]:
        return SendInvitationsResponse(
            sent=[],
            failed=[],
            total_sent=0,
            requires_payment=True,
            email_provider_configured=bool((settings.RESEND_API_KEY or "").strip()),
        )

    seen: set[str] = set()
    recipients: list[tuple[str, Optional[str], Optional[str]]] = []
    for person in payload.invitees:
        normalized = str(person.email).strip().lower()
        if normalized and normalized not in seen:
            seen.add(normalized)
            recipients.append((normalized, person.first_name, person.last_name))
    for raw in payload.emails:
        normalized = str(raw).strip().lower()
        if normalized and normalized not in seen:
            seen.add(normalized)
            recipients.append((normalized, None, None))

    available_slots = max(paywall["team_member_limit"] - paywall["team_member_count"], 0)
    sent = []
    failed = []
    for index, (email, first_name, last_name) in enumerate(recipients):
        if index >= available_slots:
            failed.append(
                {
                    "email": email,
                    "error": (
                        f"Seat limit reached ({paywall['team_member_limit']} seats). "
                        "Increase team size or revoke pending invites."
                    ),
                }
            )
            continue
        try:
            # Savepoint so one failed invite (e.g. email send) does not poison the whole transaction
            with db.begin_nested():
                service.create_email_invitation(
                    db=db,
                    org_id=target_org_id,
                    invited_by_id=auth.user_id,
                    email=email,
                    role=requested_role,
                    first_name=first_name,
                    last_name=last_name,
                )
            sent.append(email)
        except Exception as e:
            logger.error(f"Failed to send invitation to {email}: {e}")
            failed.append({"email": email, "error": str(e)})

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise

    email_provider_configured = bool((settings.RESEND_API_KEY or "").strip())
    return SendInvitationsResponse(
        sent=sent,
        failed=failed,
        total_sent=len(sent),
        email_provider_configured=email_provider_configured,
    )


@router.post("/create-link", response_model=InviteLinkResponse)
def create_invite_link(
    payload: CreateInviteLinkRequest,
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Generate a shareable invite link."""
    requested_role = service.normalize_invite_role(payload.role)

    paywall = service.check_paywall(db, auth.org_id)
    if paywall["requires_payment"]:
        raise HTTPException(status_code=403, detail=paywall["message"])

    available_slots = max(paywall["team_member_limit"] - paywall["team_member_count"], 0)
    max_uses = payload.max_uses
    if max_uses is not None:
        max_uses = min(max(0, max_uses), available_slots)
        if max_uses < 1:
            raise HTTPException(
                status_code=403,
                detail="No remaining seats for invite links. Revoke pending invites or upgrade.",
            )

    link = service.create_invite_link(
        db=db,
        org_id=auth.org_id,
        created_by_id=auth.user_id,
        role=requested_role,
        max_uses=max_uses,
        expires_in_days=payload.expires_in_days,
    )
    db.commit()

    return InviteLinkResponse(
        id=link.id,
        token=link.token,
        url=f"{settings.FRONTEND_URL}/invite/{link.token}",
        role=link.role,
        max_uses=link.max_uses,
        use_count=link.use_count,
        active=link.active,
        created_at=link.created_at,
        expires_at=link.expires_at,
    )


@router.get("/list", response_model=InvitationListResponse)
def list_invitations(
    auth: AuthContext = Depends(require_minimum_role_ctx(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """List all invitations and invite links for the organization."""
    if auth.org_id:
        expired_n = service.sync_expired_invitations(db, org_id=auth.org_id)
        healed_n = service.sync_pending_invites_for_joined_members(db, auth.org_id)
        if expired_n or healed_n:
            db.commit()

    invitations = (
        db.query(TeamInvitation)
        .filter(TeamInvitation.organization_id == auth.org_id)
        .order_by(TeamInvitation.created_at.desc())
        .all()
    )

    links = (
        db.query(TeamInviteLink)
        .filter(TeamInviteLink.organization_id == auth.org_id)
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
            url=f"{settings.FRONTEND_URL}/invite/{lnk.token}",
            role=lnk.role,
            max_uses=lnk.max_uses,
            use_count=lnk.use_count,
            active=lnk.active,
            created_at=lnk.created_at,
            expires_at=lnk.expires_at,
        )
        for lnk in links
    ]

    total_pending = sum(1 for i in invitations if service.is_invite_pending(i))
    total_accepted = sum(1 for i in invitations if i.status == "accepted")

    return InvitationListResponse(
        invitations=invitation_responses,
        invite_links=link_responses,
        total_invitations=len(invitations),
        total_pending=total_pending,
        total_accepted=total_accepted,
    )


@router.post("/revoke/{invitation_id}")
def revoke_invitation(
    invitation_id: UUID,
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    """Revoke an email invitation or deactivate an invite link."""
    # Try email invitation first
    invitation = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.id == invitation_id,
            TeamInvitation.organization_id == auth.org_id,
        )
        .first()
    )
    if invitation:
        if invitation.status != "pending":
            raise HTTPException(status_code=400, detail="Can only revoke pending invitations")
        invitation.status = "cancelled"
        db.commit()
        return {"success": True, "message": "Invitation revoked"}

    # Try invite link
    link = (
        db.query(TeamInviteLink)
        .filter(
            TeamInviteLink.id == invitation_id,
            TeamInviteLink.organization_id == auth.org_id,
        )
        .first()
    )
    if link:
        link.active = False
        db.commit()
        return {"success": True, "message": "Invite link deactivated"}

    raise HTTPException(status_code=404, detail="Invitation not found")


@router.get("/validate/{token}", response_model=ValidateTokenResponse)
def validate_token(
    token: str,
    db: Session = Depends(get_db),
):
    """Public endpoint: validate an invite token."""
    result = service.validate_invite_token(db, token)
    return ValidateTokenResponse(**result)


@router.get("/pending-for-me", response_model=PendingInviteForMeResponse)
def pending_invite_for_me(
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Whether the signed-in user has a pending email invitation (blocks generic login)."""
    jwt_email = getattr(user, "email", None) or ""
    invitation = service.find_pending_invite_for_email(db, jwt_email)
    if not invitation:
        return PendingInviteForMeResponse(has_pending=False)

    org = db.query(Organization).filter(Organization.id == invitation.organization_id).first()
    return PendingInviteForMeResponse(
        has_pending=True,
        invite_token=invitation.invite_token,
        organization_name=org.name if org else None,
        email=invitation.email,
    )


@router.post("/accept/{token}", response_model=AcceptInvitationResponse)
def accept_invitation(
    token: str,
    auth: AuthContext = Depends(get_auth_context),
    user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Accept an invitation and join the organization."""
    jwt_email = getattr(user, "email", None) or ""
    jwt_full_name = getattr(user, "full_name", None) or ""
    result = service.accept_invitation(
        db, token, auth.user_id, jwt_email=jwt_email, jwt_full_name=jwt_full_name
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result["message"])

    db.commit()

    return AcceptInvitationResponse(
        success=True,
        profile_id=result["profile_id"],
        organization_id=result["organization_id"],
        role=result["role"],
        requires_personal_setup=result["requires_personal_setup"],
        message=result["message"],
    )


@router.post("/check-paywall", response_model=PaywallCheckResponse)
def check_paywall(
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
):
    """Check subscription limits for inviting team members."""
    result = service.check_paywall(db, auth.org_id)
    return PaywallCheckResponse(**result)


@router.put("/personal-setup", response_model=PersonalSetupResponse)
def save_personal_setup(
    payload: PersonalSetupRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Save rep personal setup after accepting an invitation."""
    result = service.save_personal_setup(
        db=db,
        profile_id=str(auth.user_id),
        personal_goals=payload.personal_goals,
        focus_areas=payload.focus_areas,
        desired_outcomes=payload.desired_outcomes,
    )

    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("message", "Failed"))

    db.commit()

    return PersonalSetupResponse(**result)


@router.post(
    "/rep-workspace-integrations/complete",
    response_model=RepWorkspaceIntegrationsCompleteResponse,
)
def complete_rep_workspace_integrations(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Mark the rep workspace integrations onboarding step complete."""
    if auth.role != "salesrep":
        raise HTTPException(status_code=403, detail="Sales reps only")
    result = service.complete_rep_workspace_integrations_onboarding(db, auth.user_id)
    if not result["success"]:
        raise HTTPException(status_code=400, detail=result.get("message", "Failed"))
    db.commit()
    return RepWorkspaceIntegrationsCompleteResponse(**result)
