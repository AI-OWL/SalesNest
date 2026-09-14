"""Resolve which dealership an owner is acting in."""

from __future__ import annotations

from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.features.auth.role_model import is_owner_role
from app.models.organizations import Organization
from app.models.profiles import Profile

if TYPE_CHECKING:
    from app.features.auth.context import AuthContext

# Shared signup stub — every new auth user is attached here until onboarding.
# It must never become a real owner's group (or a child of one).
ONBOARDING_PLACEHOLDER_ORG_ID = UUID("a0000000-0000-0000-0000-000000000001")


def is_shared_onboarding_placeholder(org_id: UUID | None) -> bool:
    return org_id is not None and org_id == ONBOARDING_PLACEHOLDER_ORG_ID


def _owner_group_label(profile: Profile) -> str:
    name = (profile.full_name or "").strip()
    if name:
        return f"{name} Group"
    email = (profile.email or "").strip()
    if "@" in email:
        return f"{email.split('@', 1)[0]} Group"
    return "Owner Group"


def _no_owner_lives_on(db: Session, org_id: UUID) -> bool:
    rows = db.query(Profile).filter(Profile.organization_id == org_id).all()
    return not any(is_owner_role(p.role) for p in rows)


def _other_owner_uses_unit(db: Session, unit_id: UUID, user_id: UUID) -> bool:
    rows = (
        db.query(Profile)
        .filter(Profile.id != user_id, Profile.active_unit_id == unit_id)
        .all()
    )
    return any(is_owner_role(p.role) for p in rows)


def adopt_owner_dealerships(
    db: Session,
    profile: Profile,
    group: Organization,
    *,
    previous_org_id: UUID | None,
    previous_active_id: UUID | None,
) -> None:
    """
    Move this owner's rooftops onto their private group.

    Isolation used to create a new empty group and drop the store they just
    onboarded (it stayed under the shared placeholder / another owner's group).
    """
    seen: set[UUID] = set()
    claimed: list[Organization] = []

    def _claim(unit: Organization | None) -> None:
        if unit is None or is_shared_onboarding_placeholder(unit.id):
            return
        if unit.id == group.id or unit.id in seen:
            return
        if (unit.kind or "dealership") == "group":
            return
        if _other_owner_uses_unit(db, unit.id, profile.id):
            return
        seen.add(unit.id)
        claimed.append(unit)

    if previous_active_id:
        _claim(db.query(Organization).filter(Organization.id == previous_active_id).first())

    prev = (
        db.query(Organization).filter(Organization.id == previous_org_id).first()
        if previous_org_id
        else None
    )
    parent_ids: list[UUID] = []
    if prev and not is_shared_onboarding_placeholder(prev.id):
        if (prev.kind or "dealership") == "group":
            parent_ids.append(prev.id)
        else:
            _claim(prev)
            if prev.parent_id:
                parent_ids.append(prev.parent_id)

    cutoff = profile.created_at
    for pid in parent_ids:
        if not (
            is_shared_onboarding_placeholder(pid)
            or other_owner_shares_org(db, pid, profile.id)
            or _no_owner_lives_on(db, pid)
        ):
            continue
        kids = (
            db.query(Organization)
            .filter(
                Organization.parent_id == pid,
                Organization.id != ONBOARDING_PLACEHOLDER_ORG_ID,
            )
            .all()
        )
        for kid in kids:
            if cutoff and kid.created_at and kid.created_at < cutoff:
                continue
            _claim(kid)

    # Orphaned rooftops from an earlier split (parent group has no owner).
    if cutoff:
        orphans = (
            db.query(Organization)
            .filter(
                Organization.id != ONBOARDING_PLACEHOLDER_ORG_ID,
                Organization.created_at >= cutoff,
            )
            .all()
        )
        for kid in orphans:
            if (kid.kind or "dealership") == "group":
                continue
            parent_id = kid.parent_id
            if parent_id and _no_owner_lives_on(db, parent_id):
                _claim(kid)
            elif parent_id and other_owner_shares_org(db, parent_id, profile.id):
                _claim(kid)

    for unit in claimed:
        unit.parent_id = group.id
        unit.kind = "dealership"

    profile.active_unit_id = claimed[0].id if claimed else previous_active_id
    if profile.active_unit_id and is_shared_onboarding_placeholder(profile.active_unit_id):
        profile.active_unit_id = claimed[0].id if claimed else None
    db.flush()


def provision_unique_owner_group(db: Session, profile: Profile) -> Organization:
    """Give this owner a private group workspace. Never reuse the signup placeholder."""
    previous_org_id = profile.organization_id
    previous_active_id = profile.active_unit_id
    group = Organization(
        id=uuid4(),
        name=_owner_group_label(profile),
        kind="group",
        hatch_enabled=True,
    )
    db.add(group)
    db.flush()
    profile.organization_id = group.id
    adopt_owner_dealerships(
        db,
        profile,
        group,
        previous_org_id=previous_org_id,
        previous_active_id=previous_active_id,
    )
    return group


def other_owner_shares_org(db: Session, org_id: UUID, user_id: UUID) -> bool:
    rows = (
        db.query(Profile)
        .filter(Profile.organization_id == org_id, Profile.id != user_id)
        .all()
    )
    return any(is_owner_role(p.role) for p in rows)


def list_child_dealerships(db: Session, group_id: UUID) -> list[Organization]:
    if is_shared_onboarding_placeholder(group_id):
        return []
    group = db.query(Organization).filter(Organization.id == group_id).first()
    if not group:
        return []
    # Owner lives on the group. Children are dealerships.
    children = (
        db.query(Organization)
        .filter(Organization.parent_id == group_id)
        .order_by(Organization.name.asc())
        .all()
    )
    if children:
        return children
    # Single-store: the home org is the dealership until a group is wrapped.
    if (group.kind or "dealership") != "group":
        return [group]
    return []


def is_unit_in_group(db: Session, group_id: UUID, unit_id: UUID) -> bool:
    return any(str(u.id) == str(unit_id) for u in list_child_dealerships(db, group_id))


def resolve_owner_active_org(db: Session, group_id: UUID, requested: str | None) -> UUID | None:
    if not requested:
        return None
    try:
        unit_id = UUID(str(requested))
    except (ValueError, TypeError):
        return None
    if is_unit_in_group(db, group_id, unit_id):
        return unit_id
    return None


def selected_unit_id(db: Session, auth: "AuthContext", group_id: UUID) -> UUID | None:
    """
    Branch the owner has explicitly selected for scoped dashboards.

    Uses the request-resolved org when it is a child dealership; otherwise the
    persisted ``active_unit_id`` when it still belongs to the group. Group home
    alone means portfolio-wide (no branch selected).
    """
    if auth.org_id and auth.org_id != group_id and is_unit_in_group(db, group_id, auth.org_id):
        return auth.org_id
    active = getattr(auth.profile, "active_unit_id", None)
    if active and is_unit_in_group(db, group_id, active):
        return active
    return None


def scope_units(
    units: list[Organization],
    selected: UUID | None,
) -> list[Organization]:
    """When a branch is selected, keep only that rooftop; else keep the full portfolio."""
    if not selected:
        return units
    return [u for u in units if u.id == selected]
