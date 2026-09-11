"""Orchestrate Settings & Admin payload + owner mutations."""

from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.features.auth.context import AuthContext
from app.features.invitations.service import (
    check_paywall,
    create_email_invitation,
    resolve_invite_org_id,
)
from app.features.owner_portfolio import aggregates
from app.features.owner_portfolio.tenancy import (
    is_unit_in_group,
    list_child_dealerships,
    scope_units,
    selected_unit_id,
)
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation

from .algorithms import merge_region_warning, normalize_role, utcnow
from .integrations import integrations_tab_payload
from .notifications import notifications_tab_payload
from .state import append_audit, load_state, save_state
from .stores import stores_tab_payload
from .types import DEFAULT_FIELD_MAPPINGS, ConnectionStatus, StoreStatus, UserRole, UserStatus
from .users import users_tab_payload

logger = logging.getLogger(__name__)


def _group(db: Session, auth: AuthContext) -> Organization:
    from app.features.owner_portfolio.service import ensure_group

    return ensure_group(db, auth)


def _parse_invite_uuid(user_id: str) -> Optional[UUID]:
    raw = user_id.split(":", 1)[1] if user_id.startswith("invite:") else user_id
    try:
        return UUID(raw)
    except (ValueError, TypeError):
        return None


def _group_org_ids(db: Session, group: Organization) -> list[UUID]:
    return [group.id] + [u.id for u in list_child_dealerships(db, group.id)]


def _invitation_in_group(
    db: Session, group: Organization, invitation_id: UUID
) -> Optional[TeamInvitation]:
    return (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.id == invitation_id,
            TeamInvitation.organization_id.in_(_group_org_ids(db, group)),
        )
        .first()
    )


def settings_admin_payload(db: Session, auth: AuthContext) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    all_units = list_child_dealerships(db, group.id)
    units = scope_units(all_units, selected_unit_id(db, auth, group.id))
    store_rows = aggregates.build_store_rows(db, units)

    users_tab = users_tab_payload(db, group=group, units=units, state=state)
    stores_tab = stores_tab_payload(db, units=units, state=state, store_rows=store_rows)
    notifications_tab = notifications_tab_payload(state)
    integrations_tab = integrations_tab_payload(db, group=group, units=units, state=state)

    try:
        from app.features.owner_portfolio.notifications.dispatcher import (
            dispatch_owner_notifications,
        )

        dispatch_owner_notifications(db, group)
        state = load_state(group)
        notifications_tab = notifications_tab_payload(state)
    except Exception:
        logger.exception("Owner notification dispatch failed during settings-admin load")

    return {
        "group_name": group.name,
        "as_of": utcnow(),
        "users": users_tab,
        "stores": stores_tab,
        "notifications": notifications_tab,
        "integrations": integrations_tab,
    }


# ─── Users ───────────────────────────────────────────────────────────────────


def invite_user(
    db: Session,
    auth: AuthContext,
    *,
    email: str,
    role: str,
    store_ids: Optional[list[str]] = None,
    name: Optional[str] = None,
) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    normalized = normalize_role(role)
    if normalized == UserRole.OWNER.value:
        raise HTTPException(status_code=400, detail="Cannot invite another owner from this screen")
    email_l = email.strip().lower()
    if not email_l or "@" not in email_l:
        raise HTTPException(status_code=400, detail="A valid email is required")

    requested: Optional[UUID] = None
    if store_ids:
        try:
            requested = UUID(str(store_ids[0]))
        except (ValueError, TypeError) as exc:
            raise HTTPException(status_code=400, detail="Store assignment is invalid") from exc
    else:
        requested = selected_unit_id(db, auth, group.id)
        if requested is None:
            units = list_child_dealerships(db, group.id)
            requested = units[0].id if units else group.id
    try:
        target_org_id = resolve_invite_org_id(db, auth, requested)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    paywall = check_paywall(db, target_org_id)
    if paywall.get("requires_payment"):
        raise HTTPException(
            status_code=400,
            detail="Team size is at the plan limit. Upgrade to send more invitations.",
        )

    try:
        create_email_invitation(
            db,
            org_id=target_org_id,
            invited_by_id=auth.user_id,
            email=email_l,
            role=normalized,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    append_audit(state, action="invite_user", detail=f"Invited {email_l} as {normalized}")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def update_user(
    db: Session,
    auth: AuthContext,
    user_id: str,
    *,
    role: Optional[str] = None,
    store_ids: Optional[list[str]] = None,
    phone: Optional[str] = None,
    confirmed: bool = False,
) -> dict[str, Any]:
    if role is not None and not confirmed:
        raise HTTPException(
            status_code=400,
            detail="Role changes require explicit confirmation",
        )
    group = _group(db, auth)
    state = load_state(group)
    overrides = dict(state.get("user_overrides") or {})
    ov = dict(overrides.get(user_id) or {})

    profile: Optional[Profile] = None
    try:
        pid = UUID(user_id)
        profile = (
            db.query(Profile)
            .filter(
                Profile.id == pid,
                Profile.organization_id.in_(_group_org_ids(db, group)),
            )
            .first()
        )
    except (ValueError, TypeError):
        profile = None

    if role is not None:
        ov["role"] = normalize_role(role)
        activity = list(ov.get("activity_log") or [])
        activity.append(
            {
                "timestamp": utcnow().isoformat(),
                "action": "Role changed",
                "detail": f"Role set to {ov['role']}",
            }
        )
        ov["activity_log"] = activity[-20:]
        if profile is not None:
            profile.role = ov["role"]
    if store_ids is not None:
        ov["assigned_store_ids"] = list(store_ids)
        if profile is not None and store_ids:
            try:
                dest = UUID(str(store_ids[0]))
            except (ValueError, TypeError) as exc:
                raise HTTPException(status_code=400, detail="Store assignment is invalid") from exc
            if dest != group.id and not is_unit_in_group(db, group.id, dest):
                raise HTTPException(status_code=400, detail="That store is not in your group")
            profile.organization_id = dest
    if phone is not None:
        ov["phone"] = phone or None

    overrides[user_id] = ov
    state["user_overrides"] = overrides
    append_audit(state, action="update_user", detail=f"Updated user {user_id}")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def deactivate_user(
    db: Session,
    auth: AuthContext,
    user_id: str,
    *,
    confirmed: bool = False,
) -> dict[str, Any]:
    if not confirmed:
        raise HTTPException(status_code=400, detail="Deactivation requires confirmation")
    group = _group(db, auth)
    state = load_state(group)

    invite_id = _parse_invite_uuid(user_id) if user_id.startswith("invite:") else None
    if invite_id is not None:
        invitation = _invitation_in_group(db, group, invite_id)
        if not invitation:
            raise HTTPException(status_code=404, detail="Invitation not found")
        if invitation.status != "pending":
            raise HTTPException(status_code=400, detail="Only pending invitations can be revoked")
        invitation.status = "cancelled"
        append_audit(state, action="revoke_invite", detail=f"Revoked invite {user_id}")
    elif user_id.startswith("pending:"):
        pending = [
            p
            for p in (state.get("pending_invites") or [])
            if isinstance(p, dict) and str(p.get("id")) != user_id
        ]
        state["pending_invites"] = pending
        append_audit(state, action="revoke_invite", detail=f"Revoked invite {user_id}")
    else:
        suspended = list(state.get("suspended_user_ids") or [])
        if user_id not in suspended:
            suspended.append(user_id)
        state["suspended_user_ids"] = suspended
        overrides = dict(state.get("user_overrides") or {})
        ov = dict(overrides.get(user_id) or {})
        ov["status"] = UserStatus.SUSPENDED.value
        activity = list(ov.get("activity_log") or [])
        activity.append(
            {
                "timestamp": utcnow().isoformat(),
                "action": "Access removed",
                "detail": "User deactivated by owner",
            }
        )
        ov["activity_log"] = activity[-20:]
        overrides[user_id] = ov
        state["user_overrides"] = overrides
        append_audit(state, action="deactivate_user", detail=f"Deactivated {user_id}")

    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def bulk_users(
    db: Session,
    auth: AuthContext,
    *,
    user_ids: list[str],
    action: str,
    store_ids: Optional[list[str]] = None,
    confirmed: bool = False,
) -> dict[str, Any]:
    if action == "deactivate" and not confirmed:
        raise HTTPException(status_code=400, detail="Bulk deactivation requires confirmation")
    group = _group(db, auth)
    state = load_state(group)
    overrides = dict(state.get("user_overrides") or {})
    suspended = list(state.get("suspended_user_ids") or [])

    for uid in user_ids:
        if action == "deactivate":
            if uid not in suspended:
                suspended.append(uid)
            ov = dict(overrides.get(uid) or {})
            ov["status"] = UserStatus.SUSPENDED.value
            overrides[uid] = ov
        elif action == "reassign_store":
            ov = dict(overrides.get(uid) or {})
            ov["assigned_store_ids"] = list(store_ids or [])
            overrides[uid] = ov

    state["suspended_user_ids"] = suspended
    state["user_overrides"] = overrides
    append_audit(
        state,
        action=f"bulk_{action}",
        detail=f"{action} for {len(user_ids)} users",
    )
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def resend_invite(db: Session, auth: AuthContext, user_id: str) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    invite_id = _parse_invite_uuid(user_id)
    if invite_id is None:
        raise HTTPException(status_code=404, detail="Invite not found")
    invitation = _invitation_in_group(db, group, invite_id)
    if not invitation or invitation.status != "pending":
        raise HTTPException(status_code=404, detail="Invite not found")
    paywall = check_paywall(db, invitation.organization_id)
    if paywall.get("requires_payment"):
        raise HTTPException(
            status_code=400,
            detail="Team size is at the plan limit. Upgrade to send more invitations.",
        )
    try:
        create_email_invitation(
            db,
            org_id=invitation.organization_id,
            invited_by_id=auth.user_id,
            email=invitation.email or "",
            role=invitation.role or UserRole.SALESREP.value,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    append_audit(state, action="resend_invite", detail=f"Resent invite {user_id}")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


# ─── Stores ──────────────────────────────────────────────────────────────────


def create_store(
    db: Session,
    auth: AuthContext,
    *,
    name: str,
    address: Optional[str] = None,
    region_id: Optional[str] = None,
    region_name: Optional[str] = None,
    admin_ids: Optional[list[str]] = None,
    franchise_tags: Optional[list[str]] = None,
) -> dict[str, Any]:
    from app.features.owner_portfolio import service as owner_service
    from app.features.owner_portfolio.schemas import CreateDealershipIn

    group = _group(db, auth)
    state = load_state(group)

    # Resolve / create region
    rid = region_id
    if region_name and not rid:
        regions = list(state.get("regions") or [])
        rid = str(uuid4())
        regions.append({"id": rid, "name": region_name.strip()})
        state["regions"] = regions

    region_label = None
    if rid:
        for r in state.get("regions") or []:
            if isinstance(r, dict) and str(r.get("id")) == str(rid):
                region_label = r.get("name")
                break

    payload = CreateDealershipIn(
        name=name.strip(),
        location_name=address,
        location_region=region_label,
        brand=(franchise_tags or [None])[0] if franchise_tags else None,
    )
    row = owner_service.create_dealership(db, auth, payload)
    sid = str(row.id)
    overrides = dict(state.get("store_overrides") or {})
    overrides[sid] = {
        "status": StoreStatus.ONBOARDING.value,
        "region_id": str(rid) if rid else None,
        "address": address,
        "assigned_admin_ids": list(admin_ids or []),
        "franchise_tags": list(franchise_tags or []),
        "created_at": utcnow().isoformat(),
        "name": name.strip(),
    }
    # Mark unit settings so overview treats as gathering data
    unit_settings = dict(row.settings) if isinstance(row.settings, dict) else {}
    unit_settings["portfolio_onboarding"] = True
    row.settings = unit_settings
    from sqlalchemy.orm.attributes import flag_modified

    flag_modified(row, "settings")
    db.add(row)

    state["store_overrides"] = overrides
    append_audit(state, action="create_store", detail=f"Created store {name} (onboarding)")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def update_store(
    db: Session,
    auth: AuthContext,
    store_id: str,
    *,
    name: Optional[str] = None,
    address: Optional[str] = None,
    region_id: Optional[str] = None,
    franchise_tags: Optional[list[str]] = None,
    admin_ids: Optional[list[str]] = None,
    status: Optional[str] = None,
    confirmed: bool = False,
) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    overrides = dict(state.get("store_overrides") or {})
    ov = dict(overrides.get(store_id) or {})

    if status == StoreStatus.ARCHIVED.value and not confirmed:
        raise HTTPException(status_code=400, detail="Archiving a store requires confirmation")

    if name is not None:
        ov["name"] = name.strip()
    if address is not None:
        ov["address"] = address
    if region_id is not None:
        ov["region_id"] = region_id or None
    if franchise_tags is not None:
        ov["franchise_tags"] = list(franchise_tags)
    if admin_ids is not None:
        ov["assigned_admin_ids"] = list(admin_ids)
    if status is not None:
        ov["status"] = status
        if status == StoreStatus.ARCHIVED.value:
            ov["archived_at"] = utcnow().isoformat()
        if status == StoreStatus.ACTIVE.value:
            ov["archived_at"] = None

    overrides[store_id] = ov
    state["store_overrides"] = overrides
    append_audit(state, action="update_store", detail=f"Updated store {store_id}")
    save_state(db, group, state)

    # Sync name onto Organization when possible
    from uuid import UUID

    try:
        uid = UUID(store_id)
        unit = db.query(Organization).filter(Organization.id == uid).first()
        if unit and name:
            unit.name = name.strip()
            db.add(unit)
        if unit and status == StoreStatus.ONBOARDING.value:
            s = dict(unit.settings) if isinstance(unit.settings, dict) else {}
            s["portfolio_onboarding"] = True
            unit.settings = s
            from sqlalchemy.orm.attributes import flag_modified

            flag_modified(unit, "settings")
            db.add(unit)
        elif unit and status == StoreStatus.ACTIVE.value:
            s = dict(unit.settings) if isinstance(unit.settings, dict) else {}
            s["portfolio_onboarding"] = False
            s["settings_admin_force_active"] = True
            unit.settings = s
            from sqlalchemy.orm.attributes import flag_modified

            flag_modified(unit, "settings")
            db.add(unit)
    except (TypeError, ValueError):
        pass

    db.commit()
    return settings_admin_payload(db, auth)


def rename_region(db: Session, auth: AuthContext, region_id: str, *, name: str) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    regions = list(state.get("regions") or [])
    found = False
    for r in regions:
        if isinstance(r, dict) and str(r.get("id")) == region_id:
            r["name"] = name.strip()
            found = True
            break
    if not found:
        raise HTTPException(status_code=404, detail="Region not found")
    state["regions"] = regions
    append_audit(state, action="rename_region", detail=f"Renamed region to {name}")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def merge_regions(
    db: Session,
    auth: AuthContext,
    *,
    source_region_id: str,
    target_region_id: str,
    confirmed: bool = False,
) -> dict[str, Any]:
    if not confirmed:
        raise HTTPException(status_code=400, detail="Merging regions requires confirmation")
    if source_region_id == target_region_id:
        raise HTTPException(status_code=400, detail="Source and target must differ")

    group = _group(db, auth)
    state = load_state(group)
    regions = [r for r in (state.get("regions") or []) if isinstance(r, dict)]
    source = next((r for r in regions if str(r.get("id")) == source_region_id), None)
    target = next((r for r in regions if str(r.get("id")) == target_region_id), None)
    if not source or not target:
        raise HTTPException(status_code=404, detail="Region not found")

    overrides = dict(state.get("store_overrides") or {})
    moved = 0
    # Also update units that match source region name via location_region — handled via overrides
    units = list_child_dealerships(db, group.id)
    for u in units:
        sid = str(u.id)
        ov = dict(overrides.get(sid) or {})
        current = ov.get("region_id")
        if current == source_region_id or (
            current is None and (getattr(u, "location_region", None) or "") == source.get("name")
        ):
            ov["region_id"] = target_region_id
            overrides[sid] = ov
            moved += 1

    for sid, ov_raw in list(overrides.items()):
        if isinstance(ov_raw, dict) and ov_raw.get("region_id") == source_region_id:
            ov_raw = dict(ov_raw)
            ov_raw["region_id"] = target_region_id
            overrides[sid] = ov_raw
            moved += 1

    state["store_overrides"] = overrides
    state["regions"] = [r for r in regions if str(r.get("id")) != source_region_id]
    warning = merge_region_warning(str(source.get("name")), str(target.get("name")), moved)
    append_audit(state, action="merge_regions", detail=warning)
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


# ─── Notifications ───────────────────────────────────────────────────────────


def update_notifications(
    db: Session,
    auth: AuthContext,
    *,
    triggers: Optional[list[dict[str, Any]]] = None,
    global_settings: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    notif = dict(state.get("notifications") or {})
    if triggers is not None:
        notif["triggers"] = triggers
    if global_settings is not None:
        current = dict(notif.get("global") or {})
        current.update(global_settings)
        notif["global"] = current
    state["notifications"] = notif
    append_audit(state, action="update_notifications", detail="Notification preferences saved")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


# ─── Integrations ────────────────────────────────────────────────────────────


def connect_integration(db: Session, auth: AuthContext, *, name: str) -> dict[str, Any]:
    group = _group(db, auth)
    key = name.strip().lower()
    org_ids = _group_org_ids(db, group)
    try:
        from app.models.crm_connections import CRMConnection

        rows = db.query(CRMConnection).filter(CRMConnection.organization_id.in_(org_ids)).all()
    except Exception:
        rows = []
    matched = [
        row
        for row in rows
        if key in (getattr(row, "provider", None) or getattr(row, "crm_type", None) or "").lower()
        and (getattr(row, "status", None) or "").lower() in {"connected", "syncing", "error"}
    ]
    if not matched:
        raise HTTPException(
            status_code=400,
            detail="Connect this CRM from workspace integrations first. This tab only shows live connections.",
        )
    state = load_state(group)
    integrations = dict(state.get("integrations") or {})
    ov = dict(integrations.get(key) or {})
    ov["disconnected"] = False
    ov["connection_status"] = (
        ConnectionStatus.CONNECTED_ISSUES.value
        if (getattr(matched[0], "status", None) or "").lower() == "error"
        else ConnectionStatus.CONNECTED_HEALTHY.value
    )
    integrations[key] = ov
    for row in matched:
        rid = str(row.id)
        row_ov = dict(integrations.get(rid) or {})
        row_ov["disconnected"] = False
        integrations[rid] = row_ov
    state["integrations"] = integrations
    append_audit(state, action="connect_integration", detail=f"Linked live {key} connection")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def disconnect_integration(
    db: Session,
    auth: AuthContext,
    integration_id: str,
    *,
    confirmed: bool = False,
) -> dict[str, Any]:
    if not confirmed:
        raise HTTPException(status_code=400, detail="Disconnect requires confirmation")
    group = _group(db, auth)
    state = load_state(group)
    integrations = dict(state.get("integrations") or {})
    ov = dict(integrations.get(integration_id) or {})
    ov["disconnected"] = True
    ov["connection_status"] = ConnectionStatus.DISCONNECTED.value
    ov["last_sync_at"] = None
    integrations[integration_id] = ov
    # Also try by name key
    for k, v in list(integrations.items()):
        if isinstance(v, dict) and (str(v.get("id")) == integration_id or k == integration_id):
            v = dict(v)
            v["disconnected"] = True
            v["connection_status"] = ConnectionStatus.DISCONNECTED.value
            integrations[k] = v
    state["integrations"] = integrations
    append_audit(state, action="disconnect_integration", detail=f"Disconnected {integration_id}")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)


def update_field_mappings(
    db: Session,
    auth: AuthContext,
    integration_id: str,
    *,
    field_mappings: list[dict[str, Any]],
) -> dict[str, Any]:
    group = _group(db, auth)
    state = load_state(group)
    integrations = dict(state.get("integrations") or {})
    ov = dict(integrations.get(integration_id) or {"id": integration_id})
    ov["field_mappings"] = field_mappings
    integrations[integration_id] = ov
    state["integrations"] = integrations
    append_audit(state, action="update_mappings", detail=f"Updated mappings for {integration_id}")
    save_state(db, group, state)
    db.commit()
    return settings_admin_payload(db, auth)
