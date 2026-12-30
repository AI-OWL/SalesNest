"""Extra stores a dealership admin manages.

The admin's home store stays in profiles.organization_id. Extra stores are
user_tenant_roles rows (source='assigned'), a table clients cannot write. The
selection lives in profiles.active_unit_id, which clients can write, so it is
checked against those grants on every request.
"""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from sqlalchemy import event, inspect, text
from sqlalchemy.orm import Session, object_session
from sqlalchemy.orm.exc import UnmappedInstanceError

from app.models.deal_feed import UserTenantRole
from app.models.profiles import Profile

from .role_model import is_dealership_admin_role

PLACEHOLDER_ORG_ID = UUID("a0000000-0000-0000-0000-000000000001")


def can_manage_stores(profile) -> bool:
    home = getattr(profile, "organization_id", None)
    return (
        bool(home)
        and home != PLACEHOLDER_ORG_ID
        and is_dealership_admin_role(getattr(profile, "role", None))
    )


def _grants(db: Session):
    return db.query(UserTenantRole).filter(
        UserTenantRole.source == "assigned", UserTenantRole.role == "manager"
    )


def granted_store_ids(db: Session, user_id: UUID) -> list[UUID]:
    rows = (
        _grants(db)
        .with_entities(UserTenantRole.tenant_id)
        .filter(UserTenantRole.user_id == user_id)
        .order_by(UserTenantRole.created_at, UserTenantRole.tenant_id)
        .all()
    )
    return [r[0] for r in rows]


def has_store_grant(db: Session, user_id: UUID, store_id: UUID) -> bool:
    return (
        _grants(db)
        .with_entities(UserTenantRole.tenant_id)
        .filter(UserTenantRole.user_id == user_id, UserTenantRole.tenant_id == store_id)
        .first()
        is not None
    )


def has_external_admin(db: Session, store_id: UUID) -> bool:
    """True when an admin whose home is another store manages this one."""
    return (
        _grants(db)
        .with_entities(UserTenantRole.user_id)
        .filter(UserTenantRole.tenant_id == store_id)
        .first()
        is not None
    )


def active_org_id(profile, db: Optional[Session] = None) -> Optional[UUID]:
    """The store this person is working in. Use instead of profile.organization_id."""
    if profile is None:
        return None
    home = profile.organization_id
    active = getattr(profile, "active_unit_id", None)
    if not active or active == home or not can_manage_stores(profile):
        return home
    if db is None:
        try:
            db = object_session(profile)
        except UnmappedInstanceError:
            db = None
    if db is not None:
        return active if has_store_grant(db, profile.id, active) else home
    from app.database import get_db_session

    with get_db_session() as own:
        return active if has_store_grant(own, profile.id, active) else home


def _left_admin_seat(profile: Profile) -> bool:
    state = inspect(profile)
    org = state.attrs.organization_id.history
    if org.added and org.deleted and org.deleted[0] and org.added[0] != org.deleted[0]:
        return True
    role = state.attrs.role.history
    return bool(
        role.added
        and role.deleted
        and is_dealership_admin_role(role.deleted[0])
        and not is_dealership_admin_role(role.added[0])
    )


@event.listens_for(Session, "before_flush")
def _revoke_on_exit(session: Session, _ctx, _instances) -> None:
    """Grants end when the admin leaves their home store or stops being an admin."""
    gone = [p for p in session.dirty if isinstance(p, Profile) and _left_admin_seat(p)]
    if not gone:
        return
    bind = session.get_bind()
    if bind.dialect.name != "postgresql":
        return
    if not session.execute(text("SELECT to_regclass('user_tenant_roles')")).scalar():
        return
    for p in gone:
        removed = session.execute(
            text("DELETE FROM user_tenant_roles WHERE user_id = :u AND source = 'assigned'"),
            {"u": p.id},
        ).rowcount
        if removed:
            p.active_unit_id = None
