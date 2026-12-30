"""List, add, and switch between the stores a dealership admin manages."""

from __future__ import annotations

from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.core.database import get_db_session
from app.features.auth.store_access import (
    active_org_id,
    can_manage_stores,
    granted_store_ids,
    has_store_grant,
)
from app.models.deal_feed import UserTenantRole
from app.models.organizations import Organization
from app.models.profiles import Profile

from .schemas import StoreCreate, StoreListOut, StoreOut

# Each store gets its own unpaid seat allowance, so self-serve creation is capped.
MAX_STORES = 10


def _admin(db: Session, user_id: UUID, *, lock: bool = False) -> Profile:
    q = db.query(Profile).filter(Profile.id == user_id)
    profile = (q.with_for_update() if lock else q).first()
    if profile is None or not can_manage_stores(profile):
        raise PermissionError("Only a store admin can manage stores here.")
    return profile


def _listing(db: Session, profile: Profile) -> StoreListOut:
    ids = [profile.organization_id, *granted_store_ids(db, profile.id)]
    orgs = {o.id: o for o in db.query(Organization).filter(Organization.id.in_(ids))}
    stores = [
        StoreOut(
            id=i,
            name=orgs[i].name,
            location=", ".join(x for x in (orgs[i].location_city, orgs[i].location_region) if x)
            or None,
            is_home=i == profile.organization_id,
        )
        for i in dict.fromkeys(ids)
        if i in orgs
    ]
    return StoreListOut(
        stores=stores,
        active_id=active_org_id(profile, db),
        can_add=len(stores) < MAX_STORES,
        max_stores=MAX_STORES,
    )


def list_stores(user_id: UUID) -> StoreListOut:
    with get_db_session() as db:
        return _listing(db, _admin(db, user_id))


def create_store(user_id: UUID, body: StoreCreate) -> StoreListOut:
    with get_db_session() as db:
        profile = _admin(db, user_id, lock=True)  # serializes double submits
        current = _listing(db, profile)
        if not current.can_add:
            raise ValueError(f"You can manage up to {MAX_STORES} stores.")
        if any(s.name.strip().lower() == body.name.lower() for s in current.stores):
            raise ValueError("You already have a store with that name.")
        home = db.get(Organization, profile.organization_id)
        # No parent_id: a child org would inherit the home store's paid plan.
        store = Organization(
            id=uuid4(),
            name=body.name,
            kind="dealership",
            location_name=body.name,
            location_city=body.city or None,
            location_region=body.region or None,
            industry=home.industry,
            timezone=home.timezone,
            hatch_enabled=home.hatch_enabled,
            team_comparison_enabled=home.team_comparison_enabled,
        )
        db.add(store)
        db.flush()
        db.add(
            UserTenantRole(user_id=user_id, tenant_id=store.id, role="manager", source="assigned")
        )
        profile.active_unit_id = store.id
        db.flush()
        return _listing(db, profile)


def select_store(user_id: UUID, store_id: UUID) -> StoreListOut:
    with get_db_session() as db:
        profile = _admin(db, user_id, lock=True)
        if store_id == profile.organization_id:
            profile.active_unit_id = None
        elif has_store_grant(db, user_id, store_id):
            profile.active_unit_id = store_id
        else:
            raise PermissionError("You don't have access to that store.")
        db.flush()
        return _listing(db, profile)
