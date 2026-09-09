"""Resolve which dealership an owner is acting in."""

from __future__ import annotations

from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.organizations import Organization

if TYPE_CHECKING:
    from app.features.auth.context import AuthContext


def list_child_dealerships(db: Session, group_id: UUID) -> list[Organization]:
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
