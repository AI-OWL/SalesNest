"""Map store admins to dealership units — same rules as GET /api/owner/managers."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation


def manager_display_name(profile: Profile) -> str:
    return (profile.full_name or "").strip() or (profile.email or "").split("@")[0].strip()


def iter_store_admin_profiles(
    db: Session,
    group: Organization,
    units: list[Organization],
    *,
    exclude_user_id: UUID | None = None,
) -> list[tuple[UUID, Profile]]:
    """Pair each store admin profile with its dealership unit (same rules as list_managers)."""
    unit_ids = [u.id for u in units]
    if not unit_ids:
        return []
    unit_id_set = set(unit_ids)
    all_org_ids = unit_ids + [group.id]

    try:
        admin_invites = (
            db.query(TeamInvitation)
            .filter(
                TeamInvitation.organization_id.in_(all_org_ids),
                TeamInvitation.role.in_(["admin", "manager"]),
                TeamInvitation.status.in_(["accepted", "pending"]),
            )
            .all()
        )
    except Exception:
        db.rollback()
        admin_invites = []

    invite_store_by_user: dict[UUID, UUID] = {}
    invite_store_by_email: dict[str, UUID] = {}
    for inv in admin_invites:
        store_id = inv.organization_id
        if store_id not in unit_id_set and store_id != group.id:
            continue
        if store_id == group.id and len(unit_ids) == 1:
            store_id = unit_ids[0]
        if inv.accepted_by_id:
            invite_store_by_user[inv.accepted_by_id] = store_id
        em = (inv.email or "").strip().lower()
        if em:
            invite_store_by_email[em] = store_id

    extra_emails = set(invite_store_by_email.keys())
    extra_user_ids = set(invite_store_by_user.keys())
    clauses = [
        Profile.organization_id.in_(all_org_ids),
        Profile.active_unit_id.in_(unit_ids),
    ]
    if extra_user_ids:
        clauses.append(Profile.id.in_(extra_user_ids))
    if extra_emails:
        clauses.append(func.lower(func.trim(Profile.email)).in_(extra_emails))

    try:
        q = db.query(Profile).filter(Profile.role.in_(["admin", "manager"]), or_(*clauses))
        if exclude_user_id:
            q = q.filter(Profile.id != exclude_user_id)
        raw_profiles = q.all()
    except Exception:
        db.rollback()
        return []

    out: list[tuple[UUID, Profile]] = []
    seen_pids: set[UUID] = set()
    for p in raw_profiles:
        email_key = (p.email or "").strip().lower()
        store_id: UUID | None = None
        if p.organization_id in unit_id_set:
            store_id = p.organization_id
        elif p.active_unit_id in unit_id_set:
            store_id = p.active_unit_id
        elif p.id in invite_store_by_user:
            store_id = invite_store_by_user[p.id]
        elif email_key in invite_store_by_email:
            store_id = invite_store_by_email[email_key]
        elif p.organization_id == group.id and len(unit_ids) == 1:
            store_id = unit_ids[0]
        if store_id is None or p.id in seen_pids:
            continue
        seen_pids.add(p.id)
        out.append((store_id, p))
    return out


def manager_names_by_unit(
    db: Session,
    group: Organization,
    units: list[Organization],
    *,
    exclude_user_id: UUID | None = None,
) -> dict[UUID, str]:
    out: dict[UUID, str] = {}
    for unit_id, profile in iter_store_admin_profiles(
        db, group, units, exclude_user_id=exclude_user_id
    ):
        if unit_id in out:
            continue
        label = manager_display_name(profile)
        if label:
            out[unit_id] = label
    return out
