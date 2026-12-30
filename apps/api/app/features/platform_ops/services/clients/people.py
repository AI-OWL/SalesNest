"""People ops — invite / resend / revoke / role / deactivate for client orgs."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.config import settings as sn_settings
from app.features.invitations import service as invite_service
from app.features.invitations.invite_auth import auth_user_exists, provision_invited_auth_user
from app.features.invitations.service import (
    INVITE_EXPIRY_DAYS,
    generate_invite_token,
    normalize_invite_role,
)
from app.features.platform_ops.models.organization import Organization
from app.features.platform_ops.models.profile import Profile
from app.features.platform_ops.schemas.client import TeamMemberOut as ClientTeamMemberOut
from app.features.platform_ops.schemas.people import (
    BulkInvitePersonRow,
    BulkInviteResponse,
    BulkInviteResultRow,
    InvitePersonRequest,
    InvitePersonResponse,
    PendingInvitationOut,
    PeopleResponse,
    TeamMemberOut,
    UpdatePersonRoleRequest,
)
from app.features.platform_ops.services.clients import audit, repository
from app.features.platform_ops.services.clients.service import _build_team_members, _is_archived
from app.models.team_invitations import TeamInvitation as SyncTeamInvitation
from app.services.email_service import _inviter_title_label, send_invite_email


def _member_out(m: ClientTeamMemberOut) -> TeamMemberOut:
    return TeamMemberOut(
        id=m.id,
        full_name=m.full_name,
        email=m.email,
        role=m.role,
        created_at=m.created_at,
        last_login_at=m.last_login_at,
        onboarding_completed=m.onboarding_completed,
        invite_status=m.invite_status,
    )


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _map_invite_role(role: str) -> str:
    """Map UI roles to DB-safe invite roles (admin | salesrep)."""
    value = (role or "").strip().lower()
    if value in {"owner"}:
        # team_invitations CHECK only allows admin|salesrep; owner becomes dealership admin.
        return "admin"
    return normalize_invite_role(value)


def _map_profile_role(role: str) -> str:
    value = (role or "").strip().lower().replace("_", "-")
    aliases = {
        "manager": "admin",
        "admin": "admin",
        "owner": "owner",
        "salesrep": "salesrep",
        "rep": "salesrep",
        "learner": "salesrep",
    }
    if value not in aliases:
        raise ValueError(f"Invalid role: {role}")
    return aliases[value]


async def _require_org(db: AsyncSession, org_id: UUID) -> Organization:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org or _is_archived(org.settings or {}):
        raise LookupError("Client not found")
    return org


async def list_people(db: AsyncSession, org_id: UUID) -> PeopleResponse:
    await _require_org(db, org_id)
    await db.run_sync(lambda sync: invite_service.sync_expired_invitations(sync, org_id=org_id))
    await db.commit()

    members_result = await db.execute(select(Profile).where(Profile.organization_id == org_id))
    profiles = members_result.scalars().all()
    logins = await repository.get_last_logins(db, [p.id for p in profiles])
    team_members = [_member_out(m) for m in await _build_team_members(db, org_id, logins)]

    pending = await repository.get_pending_invitations(db, org_id)
    pending_invitations = [
        PendingInvitationOut(
            id=row["id"],
            email=row["email"],
            role=row["role"],
            status=row["status"],
            created_at=row["created_at"],
            expires_at=row["expires_at"],
        )
        for row in pending
    ]
    return PeopleResponse(
        team_members=team_members,
        pending_invitations=pending_invitations,
        member_count=len(team_members),
        pending_count=len(pending_invitations),
    )


def _create_invitation_sync(
    sync: Session,
    *,
    org_id: UUID,
    invited_by_id: UUID,
    email: str,
    role: str,
    send_email: bool,
    full_name: Optional[str],
) -> Dict[str, Any]:
    email_norm = (email or "").strip().lower()
    if not email_norm:
        raise ValueError("Email is required")

    role_normalized = _map_invite_role(role)
    if invite_service._find_org_member_by_invite_email(sync, org_id, email_norm):
        raise ValueError("This email already belongs to a member of this organization.")

    existing = (
        sync.query(SyncTeamInvitation)
        .filter(
            SyncTeamInvitation.organization_id == org_id,
            func.lower(SyncTeamInvitation.email) == email_norm,
            SyncTeamInvitation.status == "pending",
        )
        .first()
    )
    if existing:
        existing.invite_token = generate_invite_token()
        existing.email = email_norm
        existing.invited_by_id = invited_by_id
        existing.role = role_normalized
        existing.expires_at = _now() + timedelta(days=INVITE_EXPIRY_DAYS)
        sync.flush()
        invitation = existing
    else:
        invitation = SyncTeamInvitation(
            organization_id=org_id,
            invited_by_id=invited_by_id,
            email=email_norm,
            role=role_normalized,
            status="pending",
            invite_token=generate_invite_token(),
            invite_type="email",
            expires_at=_now() + timedelta(days=INVITE_EXPIRY_DAYS),
        )
        sync.add(invitation)
        sync.flush()

    _, temporary_password = provision_invited_auth_user(sync, email_norm, role_normalized)
    if temporary_password is None and not auth_user_exists(sync, email_norm):
        raise ValueError(
            "Could not create a login for this email. "
            "Ensure SUPABASE_SERVICE_ROLE_KEY is configured, then try again."
        )

    email_sent = False
    preview_only = not bool((sn_settings.RESEND_API_KEY or "").strip())
    email_error_msg: Optional[str] = None
    if send_email:
        from app.models import Organization as SyncOrg
        from app.models import Profile as SyncProfile

        inviter = sync.query(SyncProfile).filter(SyncProfile.id == invited_by_id).first()
        org = sync.query(SyncOrg).filter(SyncOrg.id == org_id).first()
        invite_url = f"{sn_settings.FRONTEND_URL.rstrip('/')}/invite/{invitation.invite_token}"
        email_error = send_invite_email(
            to_email=email_norm,
            inviter_name=(inviter.full_name if inviter else None) or full_name or "SalesNest Ops",
            org_name=org.name if org else "SalesNest",
            invite_url=invite_url,
            role=role_normalized,
            expiry_days=INVITE_EXPIRY_DAYS,
            temporary_password=temporary_password,
            inviter_title=_inviter_title_label(inviter.role if inviter else "admin"),
        )
        if email_error:
            # Keep the invite row so ops can copy the URL / resend later.
            email_error_msg = email_error
            email_sent = False
        else:
            email_sent = not preview_only

    return {
        "id": invitation.id,
        "email": invitation.email,
        "role": invitation.role,
        "status": invitation.status,
        "created_at": invitation.created_at,
        "expires_at": invitation.expires_at,
        "invite_token": invitation.invite_token,
        "temporary_password": temporary_password,
        "email_sent": email_sent,
        "preview_only": preview_only or bool(email_error_msg),
        "email_error": email_error_msg,
    }


async def invite_person(
    db: AsyncSession,
    org_id: UUID,
    invited_by_id: UUID,
    payload: InvitePersonRequest,
) -> InvitePersonResponse:
    await _require_org(db, org_id)

    def _run(sync: Session):
        return _create_invitation_sync(
            sync,
            org_id=org_id,
            invited_by_id=invited_by_id,
            email=payload.email,
            role=payload.role,
            send_email=payload.send_email,
            full_name=payload.full_name,
        )

    row = await db.run_sync(_run)
    await db.commit()

    await audit.write_audit_log(
        db,
        action="people.invited",
        target_id=org_id,
        metadata={
            "email": row["email"],
            "role": row["role"],
            "invitation_id": str(row["id"]),
            "send_email": payload.send_email,
            "email_sent": row["email_sent"],
        },
    )
    await db.commit()

    invite_url = f"{sn_settings.FRONTEND_URL.rstrip('/')}/invite/{row['invite_token']}"
    return InvitePersonResponse(
        invitation=PendingInvitationOut(
            id=row["id"],
            email=row["email"],
            role=row["role"],
            status=row["status"],
            created_at=row["created_at"],
            expires_at=row["expires_at"],
        ),
        invite_url=invite_url,
        email_sent=bool(row["email_sent"]),
        temporary_password=(
            row["temporary_password"]
            if (not row["email_sent"] or row.get("preview_only"))
            else None
        ),
    )


async def invite_people_bulk(
    db: AsyncSession,
    org_id: UUID,
    invited_by_id: UUID,
    rows: List[BulkInvitePersonRow],
    *,
    send_email: bool = True,
) -> BulkInviteResponse:
    await _require_org(db, org_id)
    results: List[BulkInviteResultRow] = []
    succeeded = 0
    failed = 0

    for row in rows:
        try:
            payload = InvitePersonRequest(
                email=row.email,
                full_name=row.full_name,
                role=row.role,
                send_email=send_email,
            )
            await invite_person(db, org_id, invited_by_id, payload)
            results.append(BulkInviteResultRow(email=row.email.strip().lower(), ok=True))
            succeeded += 1
        except Exception as exc:
            results.append(
                BulkInviteResultRow(
                    email=(row.email or "").strip().lower(),
                    ok=False,
                    error=str(exc),
                )
            )
            failed += 1

    return BulkInviteResponse(results=results, succeeded=succeeded, failed=failed)


async def resend_invitation(
    db: AsyncSession,
    org_id: UUID,
    invited_by_id: UUID,
    invitation_id: UUID,
) -> InvitePersonResponse:
    await _require_org(db, org_id)

    def _load(sync: Session) -> SyncTeamInvitation:
        inv = (
            sync.query(SyncTeamInvitation)
            .filter(
                SyncTeamInvitation.id == invitation_id,
                SyncTeamInvitation.organization_id == org_id,
            )
            .first()
        )
        if not inv:
            raise LookupError("Invitation not found")
        if inv.status != "pending":
            raise ValueError(f"Cannot resend invitation with status={inv.status}")
        return inv

    inv = await db.run_sync(_load)
    payload = InvitePersonRequest(email=inv.email, role=inv.role, send_email=True)
    return await invite_person(db, org_id, invited_by_id, payload)


async def revoke_invitation(
    db: AsyncSession,
    org_id: UUID,
    invitation_id: UUID,
) -> Dict[str, Any]:
    await _require_org(db, org_id)

    def _revoke(sync: Session) -> str:
        inv = (
            sync.query(SyncTeamInvitation)
            .filter(
                SyncTeamInvitation.id == invitation_id,
                SyncTeamInvitation.organization_id == org_id,
            )
            .first()
        )
        if not inv:
            raise LookupError("Invitation not found")
        if inv.status != "pending":
            raise ValueError(f"Cannot revoke invitation with status={inv.status}")
        inv.status = "cancelled"
        sync.flush()
        return inv.email

    email = await db.run_sync(_revoke)
    await db.commit()
    await audit.write_audit_log(
        db,
        action="people.revoked",
        target_id=org_id,
        metadata={"invitation_id": str(invitation_id), "email": email},
    )
    await db.commit()
    return {"ok": True, "invitation_id": str(invitation_id), "status": "cancelled"}


async def update_person_role(
    db: AsyncSession,
    org_id: UUID,
    user_id: UUID,
    payload: UpdatePersonRoleRequest,
) -> TeamMemberOut:
    await _require_org(db, org_id)
    new_role = _map_profile_role(payload.role)

    result = await db.execute(
        select(Profile).where(Profile.id == user_id, Profile.organization_id == org_id)
    )
    profile = result.scalar_one_or_none()
    if not profile:
        raise LookupError("User not found in this organization")

    old_role = profile.role
    if new_role == "owner":
        # Ensure at most one owner: demote other owners in this org to admin.
        others = await db.execute(
            select(Profile).where(
                Profile.organization_id == org_id,
                Profile.role == "owner",
                Profile.id != user_id,
            )
        )
        for other in others.scalars().all():
            other.role = "admin"

    profile.role = new_role
    await db.commit()

    await audit.write_audit_log(
        db,
        action="people.role_changed",
        target_id=org_id,
        metadata={
            "user_id": str(user_id),
            "from": old_role,
            "to": new_role,
        },
    )
    await db.commit()

    logins = await repository.get_last_logins(db, [user_id])
    members = await _build_team_members(db, org_id, logins)
    for m in members:
        if m.id == user_id:
            return _member_out(m)
    raise LookupError("User not found after role update")


async def deactivate_person(
    db: AsyncSession,
    org_id: UUID,
    user_id: UUID,
) -> Dict[str, Any]:
    await _require_org(db, org_id)
    result = await db.execute(
        select(Profile).where(Profile.id == user_id, Profile.organization_id == org_id)
    )
    profile = result.scalar_one_or_none()
    if not profile:
        raise LookupError("User not found in this organization")

    from app.features.platform_ops.services.auth_admin import set_auth_user_banned

    set_auth_user_banned(user_id, banned=True)
    # Soft-detach from org so they no longer appear in roster as active.
    settings_note = {"deactivated_at": _now().isoformat(), "previous_org_id": str(org_id)}
    await db.execute(
        text(
            """
            UPDATE profiles
            SET organization_id = NULL,
                onboarding_data = COALESCE(onboarding_data, '{}'::jsonb) || CAST(:meta AS jsonb)
            WHERE id = :user_id
            """
        ),
        {"user_id": str(user_id), "meta": __import__("json").dumps(settings_note)},
    )
    await db.execute(
        text(
            "DELETE FROM user_tenant_roles "
            "WHERE user_id = CAST(:user_id AS uuid) AND source = 'assigned'"
        ),
        {"user_id": str(user_id)},
    )
    await db.commit()
    await audit.write_audit_log(
        db,
        action="people.deactivated",
        target_id=org_id,
        metadata={"user_id": str(user_id), "email": profile.email},
    )
    await db.commit()
    return {"ok": True, "user_id": str(user_id)}
