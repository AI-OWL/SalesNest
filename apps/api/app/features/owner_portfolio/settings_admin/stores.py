"""Build Store/Branch Management tab payload."""

from __future__ import annotations

from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.organizations import Organization
from app.models.profiles import Profile

from .algorithms import utcnow
from .overview_status import infer_store_status
from .state import ensure_regions_from_units, region_id_for_name
from .types import StoreStatus, UserRole


def _admin_ids_for_unit(db: Session, unit_id) -> list[str]:
    rows = (
        db.query(Profile)
        .filter(
            Profile.organization_id == unit_id,
            Profile.role.in_(["admin", "manager"]),
        )
        .all()
    )
    return [str(p.id) for p in rows]


def _admin_names(db: Session, ids: list[str]) -> list[str]:
    if not ids:
        return []
    from uuid import UUID

    uuids = []
    for i in ids:
        try:
            uuids.append(UUID(i))
        except (TypeError, ValueError):
            continue
    if not uuids:
        return []
    rows = db.query(Profile).filter(Profile.id.in_(uuids)).all()
    by_id = {str(p.id): (p.full_name or p.email or "Admin") for p in rows}
    return [by_id[i] for i in ids if i in by_id]


def build_stores(
    db: Session,
    *,
    units: list[Organization],
    state: dict[str, Any],
    store_rows: Optional[list[Any]] = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    regions = ensure_regions_from_units(state, units)
    region_by_id = {str(r["id"]): r for r in regions if isinstance(r, dict) and r.get("id")}
    overrides: dict[str, Any] = state.get("store_overrides") or {}
    row_by_id: dict[str, Any] = {}
    if store_rows:
        for s in store_rows:
            did = getattr(s, "dealership_id", None)
            if did is not None:
                row_by_id[str(did)] = s

    stores: list[dict[str, Any]] = []
    for u in units:
        sid = str(u.id)
        ov = overrides.get(sid) if isinstance(overrides.get(sid), dict) else {}
        metrics = row_by_id.get(sid)

        # Region: override → matched from location_region → null
        region_id = ov.get("region_id")
        if region_id is None:
            region_id = region_id_for_name(regions, getattr(u, "location_region", None))

        status = ov.get("status")
        if not status:
            status = infer_store_status(unit=u, metrics=metrics)

        address_parts = [
            ov.get("address") or getattr(u, "location_name", None) or "",
        ]
        city = getattr(u, "location_city", None)
        if city and city not in (address_parts[0] or ""):
            address_parts.append(city)
        address = ", ".join(p for p in address_parts if p) or None

        admin_ids = ov.get("assigned_admin_ids")
        if not isinstance(admin_ids, list):
            admin_ids = _admin_ids_for_unit(db, u.id)
        else:
            admin_ids = [str(x) for x in admin_ids]

        tags = ov.get("franchise_tags")
        if not isinstance(tags, list):
            tags = [u.brand] if getattr(u, "brand", None) else []

        created = ov.get("created_at")
        if not created and getattr(u, "created_at", None):
            created = u.created_at.isoformat() if hasattr(u.created_at, "isoformat") else None

        region_name = None
        if region_id and str(region_id) in region_by_id:
            region_name = region_by_id[str(region_id)].get("name")

        stores.append(
            {
                "id": sid,
                "name": ov.get("name") or u.name,
                "address": address,
                "region_id": str(region_id) if region_id else None,
                "region_name": region_name,
                "status": status,
                "assigned_admin_ids": admin_ids,
                "assigned_admin_names": _admin_names(db, admin_ids),
                "franchise_tags": [str(t) for t in tags if t],
                "created_at": created or utcnow().isoformat(),
                "archived_at": ov.get("archived_at"),
                "brand": getattr(u, "brand", None),
                "city": getattr(u, "location_city", None),
            }
        )

    # Include archived-only synthetic stores from overrides that aren't live units
    live_ids = {str(u.id) for u in units}
    for sid, ov in overrides.items():
        if sid in live_ids or not isinstance(ov, dict):
            continue
        if ov.get("status") != StoreStatus.ARCHIVED.value:
            continue
        region_id = ov.get("region_id")
        region_name = None
        if region_id and str(region_id) in region_by_id:
            region_name = region_by_id[str(region_id)].get("name")
        stores.append(
            {
                "id": sid,
                "name": ov.get("name") or "Archived store",
                "address": ov.get("address"),
                "region_id": str(region_id) if region_id else None,
                "region_name": region_name,
                "status": StoreStatus.ARCHIVED.value,
                "assigned_admin_ids": [str(x) for x in (ov.get("assigned_admin_ids") or [])],
                "assigned_admin_names": [],
                "franchise_tags": [str(t) for t in (ov.get("franchise_tags") or []) if t],
                "created_at": ov.get("created_at") or utcnow().isoformat(),
                "archived_at": ov.get("archived_at"),
                "brand": None,
                "city": None,
            }
        )

    # Region store counts
    region_out: list[dict[str, Any]] = []
    for r in regions:
        if not isinstance(r, dict) or not r.get("id"):
            continue
        rid = str(r["id"])
        count = sum(
            1
            for s in stores
            if s.get("region_id") == rid and s.get("status") != StoreStatus.ARCHIVED.value
        )
        region_out.append(
            {
                "id": rid,
                "name": r.get("name") or "Region",
                "store_count": count,
                "store_ids": [s["id"] for s in stores if s.get("region_id") == rid],
            }
        )

    return stores, region_out


def stores_tab_payload(
    db: Session,
    *,
    units: list[Organization],
    state: dict[str, Any],
    store_rows: Optional[list[Any]] = None,
) -> dict[str, Any]:
    stores, regions = build_stores(db, units=units, state=state, store_rows=store_rows)
    admins = (
        db.query(Profile)
        .filter(
            Profile.organization_id.in_([u.id for u in units]),
            Profile.role.in_(["admin", "manager"]),
        )
        .all()
    )
    return {
        "stores": stores,
        "regions": regions,
        "available_admins": [
            {
                "id": str(p.id),
                "name": p.full_name or p.email or "Admin",
                "email": p.email or "",
                "role": UserRole.ADMIN.value,
            }
            for p in admins
        ],
    }
