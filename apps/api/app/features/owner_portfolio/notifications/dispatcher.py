"""Dispatch owner portfolio alerts from live signals using Settings Admin prefs."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.features.auth.role_model import is_owner_role
from app.features.client_compat import notification_feed as nf
from app.features.owner_portfolio import aggregates
from app.features.owner_portfolio import overview as overview_agg
from app.features.owner_portfolio.settings_admin.state import load_state, save_state
from app.features.owner_portfolio.settings_admin.types import TriggerCategory
from app.features.owner_portfolio.tenancy import list_child_dealerships
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.services.email_service import send_owner_portfolio_alert_email

from .algorithms import (
    cooldown_key,
    in_quiet_hours,
    is_high_severity,
    master_muted,
    resolve_owner_timezone,
    severity_for_category,
    should_deliver,
    sort_events_worst_first,
    trigger_from_alert_type,
    weekly_digest_due,
)

logger = logging.getLogger(__name__)

ACTION_URL = "/owner/briefing"
CRM_CATEGORY = "crm_sync_unhealthy"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _owner_profile(db: Session, group: Organization) -> Optional[Profile]:
    rows = db.query(Profile).filter(Profile.organization_id == group.id).all()
    owners = [p for p in rows if is_owner_role(p.role)]
    return owners[0] if owners else None


def _trigger_map(notif: dict[str, Any]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for t in notif.get("triggers") or []:
        if isinstance(t, dict) and t.get("trigger_category"):
            out[str(t["trigger_category"])] = t
    return out


def _append_inbox(profile: Profile, item: dict[str, Any]) -> None:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed: list[dict[str, Any]] = list(inbox.get("pushed_items") or [])
    item_id = item.get("id")
    if item_id:
        pushed = [p for p in pushed if p.get("id") != item_id]
    pushed.append(item)
    profile.onboarding_data = {**od, nf.INBOX_KEY: {**inbox, "pushed_items": pushed[-50:]}}
    flag_modified(profile, "onboarding_data")


def _health_band_events(
    snapshots: list[Any],
    last_bands: dict[str, str],
) -> tuple[list[dict[str, Any]], dict[str, str]]:
    events: list[dict[str, Any]] = []
    next_bands = dict(last_bands)
    for snap in snapshots:
        if getattr(snap, "data_insufficient", False):
            continue
        sid = str(getattr(snap, "dealership_id", "") or "")
        if not sid:
            continue
        band = str(getattr(snap, "health_band", "") or "")
        prev = last_bands.get(sid)
        next_bands[sid] = band
        if prev is None:
            continue
        if band not in {"red", "yellow"}:
            continue
        if prev == band:
            continue
        if prev == "red" and band == "yellow":
            continue
        name = getattr(snap, "dealership_name", None) or "Store"
        events.append(
            {
                "id": f"on_{sid}_health",
                "category": TriggerCategory.STORE_HEALTH_CHANGE.value,
                "store_id": sid,
                "store_name": name,
                "title": f"{name} health is {band}",
                "body": f"{name} moved into the {band} health band. Open Briefing for the live signal.",
                "severity": severity_for_category(
                    TriggerCategory.STORE_HEALTH_CHANGE.value, health_band=band
                ),
                "health_band": band,
                "timestamp": _utcnow().isoformat(),
            }
        )
    return events, next_bands


def _risk_events(risks: list[Any]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for risk in risks:
        if getattr(risk, "status", None) and str(risk.status) != "open":
            continue
        category = trigger_from_alert_type(str(getattr(risk, "risk_type", "") or ""))
        if category not in {
            TriggerCategory.TURNOVER_RISK.value,
            TriggerCategory.MANAGER_DISENGAGEMENT.value,
        }:
            continue
        sid = str(getattr(risk, "dealership_id", "") or "")
        name = getattr(risk, "store_name", None) or "Store"
        rtype = str(getattr(risk, "risk_type", "") or category)
        events.append(
            {
                "id": f"on_{sid}_{category}",
                "category": category,
                "store_id": sid or "portfolio",
                "store_name": name,
                "title": f"{name} {rtype.lower()}",
                "body": str(
                    getattr(risk, "root_cause", None) or getattr(risk, "detail", None) or rtype
                ),
                "severity": severity_for_category(category),
                "timestamp": _utcnow().isoformat(),
            }
        )
    return events


def _dna_events(digest_entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for entry in digest_entries:
        if (
            trigger_from_alert_type(str(entry.get("alert_type") or ""))
            != TriggerCategory.DNA_STALENESS.value
        ):
            continue
        name = str(entry.get("store_name") or "Store")
        sid = str(entry.get("store_id") or "portfolio")
        events.append(
            {
                "id": f"on_{sid}_dna",
                "category": TriggerCategory.DNA_STALENESS.value,
                "store_id": sid,
                "store_name": name,
                "title": f"{name} Company Information is stale",
                "body": str(
                    entry.get("detail_line")
                    or entry.get("headline")
                    or "Company Information needs a refresh."
                ),
                "severity": severity_for_category(TriggerCategory.DNA_STALENESS.value),
                "timestamp": str(entry.get("timestamp") or _utcnow().isoformat()),
            }
        )
    return events


def _approval_events(
    actions: list[dict[str, Any]],
    first_seen: dict[str, str],
    now: datetime,
) -> tuple[list[dict[str, Any]], dict[str, str]]:
    events: list[dict[str, Any]] = []
    next_seen = dict(first_seen)
    cutoff = now - timedelta(days=3)
    for action in actions:
        if str(action.get("status") or "") != "pending":
            continue
        aid = str(action.get("id") or "")
        if not aid:
            continue
        seen = first_seen.get(aid)
        if not seen:
            next_seen[aid] = now.isoformat()
            continue
        from .algorithms import parse_iso

        first = parse_iso(seen)
        if first is None or first > cutoff:
            continue
        name = str(action.get("store_name") or "Store")
        sid = str(action.get("store_id") or "portfolio")
        events.append(
            {
                "id": f"on_{aid}_approval",
                "category": TriggerCategory.PENDING_APPROVALS.value,
                "store_id": sid,
                "store_name": name,
                "title": f"{name} has an approval waiting",
                "body": str(
                    action.get("headline")
                    or action.get("reason_line")
                    or "A DNA or module change is still pending."
                ),
                "severity": severity_for_category(TriggerCategory.PENDING_APPROVALS.value),
                "timestamp": now.isoformat(),
            }
        )
    return events, next_seen


def _crm_events(db: Session, org_ids: list[UUID]) -> list[dict[str, Any]]:
    if not org_ids:
        return []
    try:
        from app.models.crm_connections import CRMConnection

        rows = db.query(CRMConnection).filter(CRMConnection.organization_id.in_(org_ids)).all()
    except Exception:
        db.rollback()
        return []
    events: list[dict[str, Any]] = []
    for row in rows:
        status = (getattr(row, "status", None) or "").lower()
        sync = (getattr(row, "last_sync_status", None) or "").lower()
        if status not in {"error"} and sync not in {"failed", "partial"}:
            continue
        provider = getattr(row, "provider", None) or "CRM"
        oid = str(row.organization_id)
        events.append(
            {
                "id": f"on_{row.id}_crm",
                "category": CRM_CATEGORY,
                "store_id": oid,
                "store_name": str(provider).title(),
                "title": f"{str(provider).title()} sync is unhealthy",
                "body": str(
                    getattr(row, "last_sync_error", None)
                    or "The live CRM connection reported an error."
                ),
                "severity": 4,
                "timestamp": _utcnow().isoformat(),
                "in_app_type": "crm_sync_unhealthy",
            }
        )
    return events


def _deliver(
    *,
    owner: Optional[Profile],
    event: dict[str, Any],
    trigger: dict[str, Any],
    now: datetime,
    last_sent: dict[str, str],
    quiet: bool,
    muted: bool,
    exempt_high: bool,
) -> bool:
    category = str(event["category"])
    store_id = str(event.get("store_id") or "portfolio")
    key = cooldown_key(store_id, category)
    high = is_high_severity(category, health_band=event.get("health_band"))
    fake_trigger = trigger or {
        "enabled": True,
        "channels": {"email": False, "in_app": True, "sms": False},
        "frequency": "immediate",
    }

    sent_any = False
    for channel in ("in_app", "email"):
        if not should_deliver(
            trigger=fake_trigger,
            now_utc=now,
            last_sent_iso=last_sent.get(key),
            quiet=quiet,
            muted=muted,
            high_severity=high,
            exempt_high_severity=exempt_high,
            channel=channel,
        ):
            continue
        if channel == "in_app" and owner is not None:
            ntype = event.get("in_app_type") or (
                "owner_weekly_digest"
                if category == TriggerCategory.WEEKLY_DIGEST.value
                else "owner_portfolio_alert"
            )
            _append_inbox(
                owner,
                {
                    "id": str(event.get("id") or uuid4()),
                    "type": ntype,
                    "title": event["title"],
                    "body": event.get("body"),
                    "action_url": ACTION_URL,
                    "is_read": False,
                    "created_at": now.isoformat(),
                    "metadata": {
                        "store_id": store_id,
                        "store_name": event.get("store_name"),
                        "category": category,
                        "severity": event.get("severity"),
                    },
                },
            )
            sent_any = True
        if channel == "email" and owner is not None and (owner.email or "").strip():
            err = send_owner_portfolio_alert_email(
                to_email=owner.email,
                title=str(event["title"]),
                body=str(event.get("body") or ""),
                action_url=ACTION_URL,
            )
            if err:
                logger.warning("Owner alert email failed: %s", err)
            else:
                sent_any = True
    if sent_any:
        last_sent[key] = now.isoformat()
    return sent_any


def dispatch_owner_notifications(
    db: Session,
    group: Organization,
    *,
    owner: Optional[Profile] = None,
) -> dict[str, Any]:
    """Evaluate live portfolio signals and deliver per Settings Admin prefs. No SMS."""
    now = _utcnow()
    owner = owner or _owner_profile(db, group)
    units = list_child_dealerships(db, group.id)
    sa_state = load_state(group)
    notif = sa_state.get("notifications") if isinstance(sa_state.get("notifications"), dict) else {}
    delivery = notif.get("delivery") if isinstance(notif.get("delivery"), dict) else {}
    last_sent = (
        dict(delivery.get("last_sent") or {}) if isinstance(delivery.get("last_sent"), dict) else {}
    )
    last_bands = (
        dict(delivery.get("last_health_band") or {})
        if isinstance(delivery.get("last_health_band"), dict)
        else {}
    )
    first_seen = (
        dict(delivery.get("approval_first_seen") or {})
        if isinstance(delivery.get("approval_first_seen"), dict)
        else {}
    )
    last_digest = (
        delivery.get("last_digest_at") if isinstance(delivery.get("last_digest_at"), str) else None
    )

    global_settings = notif.get("global") if isinstance(notif.get("global"), dict) else {}
    quiet_cfg = (
        global_settings.get("quiet_hours")
        if isinstance(global_settings.get("quiet_hours"), dict)
        else {}
    )
    od = owner.onboarding_data if owner and isinstance(owner.onboarding_data, dict) else {}
    tz_name = resolve_owner_timezone(
        global_settings.get("timezone"),
        od.get("timezone") if isinstance(od, dict) else None,
        (group.settings or {}).get("timezone") if isinstance(group.settings, dict) else None,
    )
    quiet = in_quiet_hours(
        now,
        tz_name=tz_name,
        start=str(quiet_cfg.get("start") or "21:00"),
        end=str(quiet_cfg.get("end") or "07:00"),
    )
    muted = master_muted(global_settings.get("master_mute_until"), now)
    exempt_high = bool(quiet_cfg.get("exempt_high_severity", True))
    triggers = _trigger_map(notif)

    stores = aggregates.build_store_rows(db, units)
    manager_lag = aggregates.build_manager_lag(db, units)
    fingerprints = aggregates.build_fingerprints(db, units, stores, manager_lag)
    lms_by_org = overview_agg.load_lms_by_org(db, units)
    kpi_map = overview_agg.load_kpi_map(db, units)
    managers = overview_agg.load_manager_names(db, units, group)
    snapshots = overview_agg.build_store_snapshots(stores, units, kpi_map, managers, lms_by_org)
    risks = overview_agg.build_portfolio_risks(
        stores,
        units,
        manager_lag,
        fingerprints,
        group,
        include_resolved=False,
        lms_by_org=lms_by_org,
    )

    from app.features.owner_portfolio.briefing.actions import build_action_items
    from app.features.owner_portfolio.briefing.builders import _load_dna_map
    from app.features.owner_portfolio.briefing.digest import build_digest_entries
    from app.features.owner_portfolio.briefing.state import load_state as load_briefing_state

    dna_map = _load_dna_map(db, units)
    briefing_state = load_briefing_state(group)
    digest = build_digest_entries(
        stores=stores,
        units=units,
        manager_lag=manager_lag,
        fingerprints=fingerprints,
        risks=risks,
        state=briefing_state,
        lms_by_org=lms_by_org,
        dna_map=dna_map,
    )
    actions = build_action_items(
        db=db,
        stores=stores,
        units=units,
        dna_map=dna_map,
        state=briefing_state,
    )

    health_events, next_bands = _health_band_events(snapshots, last_bands)
    pending_events, next_seen = _approval_events(
        [a for a in actions if isinstance(a, dict)], first_seen, now
    )
    events = (
        health_events
        + _risk_events(risks)
        + _dna_events(digest)
        + pending_events
        + _crm_events(db, [group.id] + [u.id for u in units])
    )

    g_digest = global_settings.get("digest_frequency") or "weekly"
    digest_trigger = triggers.get(TriggerCategory.WEEKLY_DIGEST.value) or {}
    if last_digest is None:
        last_digest = now.isoformat()
    elif digest_trigger.get("enabled", True) and weekly_digest_due(last_digest, now, g_digest):
        open_n = sum(1 for r in risks if str(getattr(r, "status", "open")) == "open")
        events.append(
            {
                "id": f"on_digest_{now.date().isoformat()}",
                "category": TriggerCategory.WEEKLY_DIGEST.value,
                "store_id": "portfolio",
                "store_name": group.name,
                "title": f"{group.name} weekly portfolio digest",
                "body": (
                    f"{open_n} open portfolio signals. Open Briefing for the full digest."
                    if open_n
                    else "No open portfolio signals this cycle. Open Briefing for context."
                ),
                "severity": 1,
                "timestamp": now.isoformat(),
                "in_app_type": "owner_weekly_digest",
            }
        )

    delivered = 0
    for event in sort_events_worst_first(events):
        category = str(event["category"])
        if category == TriggerCategory.BENCHMARK_UPDATE.value:
            continue
        if category == CRM_CATEGORY:
            trig = {
                "enabled": True,
                "channels": {"email": False, "in_app": True, "sms": False},
                "frequency": "immediate",
            }
        else:
            trig = triggers.get(category) or {
                "enabled": True,
                "channels": {"email": True, "in_app": True, "sms": False},
                "frequency": "immediate",
            }
        if _deliver(
            owner=owner,
            event=event,
            trigger=trig,
            now=now,
            last_sent=last_sent,
            quiet=quiet,
            muted=muted,
            exempt_high=exempt_high,
        ):
            delivered += 1
            if category == TriggerCategory.WEEKLY_DIGEST.value:
                last_digest = now.isoformat()

    notif["delivery"] = {
        "last_sent": last_sent,
        "last_health_band": next_bands,
        "approval_first_seen": next_seen,
        "last_digest_at": last_digest,
        "last_run_at": now.isoformat(),
        "timezone_used": tz_name,
    }
    sa_state["notifications"] = notif
    save_state(db, group, sa_state)
    db.commit()
    return {"delivered": delivered, "evaluated": len(events), "timezone": tz_name}
