"""CRM & Integrations tab builders."""

from __future__ import annotations

from datetime import timedelta
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models.organizations import Organization

from .algorithms import relative_sync_phrase, sync_health_line, utcnow
from .types import (
    DEFAULT_FIELD_MAPPINGS,
    INTEGRATION_DISPLAY,
    ConnectionStatus,
    IntegrationName,
    SyncLogStatus,
)


def _seed_sync_log(name: str, *, healthy: bool, now) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for i, hours_ago in enumerate([2, 26, 50, 74]):
        failed = 0 if healthy or i > 0 else 8
        processed = 350
        status = SyncLogStatus.SUCCESS.value
        reasons: list[str] = []
        if failed:
            status = SyncLogStatus.PARTIAL.value
            reasons = ["a missing required field"]
        events.append(
            {
                "id": str(uuid4()),
                "timestamp": (now - timedelta(hours=hours_ago)).isoformat(),
                "records_processed": processed,
                "records_failed": failed,
                "status": status,
                "duration_ms": 4200 + i * 300,
                "failure_reasons": reasons,
                "detail": f"{INTEGRATION_DISPLAY.get(name, name)} sync",
            }
        )
    return events


def _from_crm_rows(
    db: Session,
    group: Organization,
    units: list[Organization],
    state: dict[str, Any],
) -> list[dict[str, Any]]:
    try:
        from app.models.crm_connections import CRMConnection
    except Exception:
        return []

    org_ids = [group.id] + [u.id for u in units]
    try:
        rows = db.query(CRMConnection).filter(CRMConnection.organization_id.in_(org_ids)).all()
    except Exception:
        return []

    now = utcnow()
    overrides: dict[str, Any] = state.get("integrations") or {}
    out: list[dict[str, Any]] = []
    for row in rows:
        provider = (
            getattr(row, "provider", None) or getattr(row, "crm_type", None) or "other"
        ).lower()
        if "hubspot" in provider:
            name = IntegrationName.HUBSPOT.value
        elif "salesforce" in provider:
            name = IntegrationName.SALESFORCE.value
        else:
            name = IntegrationName.OTHER.value

        iid = str(getattr(row, "id", uuid4()))
        ov = overrides.get(iid) if isinstance(overrides.get(iid), dict) else {}
        if ov.get("disconnected"):
            status = ConnectionStatus.DISCONNECTED.value
        else:
            status = ov.get("connection_status") or ConnectionStatus.CONNECTED_HEALTHY.value

        last = ov.get("last_sync_at")
        if not last and getattr(row, "last_sync_at", None):
            last = row.last_sync_at.isoformat() if hasattr(row.last_sync_at, "isoformat") else None
        last_dt = None
        if isinstance(last, str):
            from .algorithms import parse_iso

            last_dt = parse_iso(last)

        processed = int(ov.get("records_processed") or 350)
        failed = int(ov.get("records_failed") or 0)
        reasons = list(ov.get("failure_reasons") or [])
        mappings = ov.get("field_mappings") or DEFAULT_FIELD_MAPPINGS.get(name, [])
        log = ov.get("sync_log") or _seed_sync_log(name, healthy=failed == 0, now=now)

        out.append(
            {
                "id": iid,
                "name": name,
                "display_name": INTEGRATION_DISPLAY.get(name, name.title()),
                "connection_status": status,
                "last_sync_at": last,
                "last_sync_label": relative_sync_phrase(last_dt, now=now),
                "sync_health_detail": (
                    {
                        "records_processed": processed,
                        "records_failed": failed,
                        "failure_reasons": reasons,
                    }
                    if failed or status == ConnectionStatus.CONNECTED_ISSUES.value
                    else None
                ),
                "sync_health_line": sync_health_line(
                    processed=processed, failed=failed, failure_reasons=reasons
                ),
                "mapping_summary": (
                    f"Mapping: {INTEGRATION_DISPLAY.get(name, name)} deal stages → "
                    "SalesNest readiness context"
                ),
                "field_mappings": mappings,
                "sync_log": log,
            }
        )
    return out


def _catalog_cards(state: dict[str, Any], existing_names: set[str]) -> list[dict[str, Any]]:
    """Always surface HubSpot + Salesforce so owners see connection CTAs."""
    now = utcnow()
    overrides: dict[str, Any] = state.get("integrations") or {}
    cards: list[dict[str, Any]] = []
    for name in (IntegrationName.HUBSPOT.value, IntegrationName.SALESFORCE.value):
        if name in existing_names:
            continue
        # Prefer named override key
        ov = overrides.get(name) if isinstance(overrides.get(name), dict) else {}
        status = ov.get("connection_status") or ConnectionStatus.DISCONNECTED.value
        if ov.get("disconnected"):
            status = ConnectionStatus.DISCONNECTED.value
        last = ov.get("last_sync_at")
        from .algorithms import parse_iso

        last_dt = parse_iso(last) if isinstance(last, str) else None
        processed = int(ov.get("records_processed") or 0)
        failed = int(ov.get("records_failed") or 0)
        reasons = list(ov.get("failure_reasons") or [])
        healthy = status == ConnectionStatus.CONNECTED_HEALTHY.value
        log = ov.get("sync_log")
        if not log and status != ConnectionStatus.DISCONNECTED.value:
            log = _seed_sync_log(name, healthy=healthy and failed == 0, now=now)
        elif not log:
            log = []

        # Demo: if still empty catalog and no overrides, show HubSpot with issues sample
        if not ov and name == IntegrationName.HUBSPOT.value and not overrides:
            status = ConnectionStatus.CONNECTED_ISSUES.value
            processed, failed = 350, 8
            reasons = ["a missing required field"]
            last_dt = now - timedelta(minutes=12)
            last = last_dt.isoformat()
            log = _seed_sync_log(name, healthy=False, now=now)

        cards.append(
            {
                "id": ov.get("id") or name,
                "name": name,
                "display_name": INTEGRATION_DISPLAY.get(name, name.title()),
                "connection_status": status,
                "last_sync_at": last,
                "last_sync_label": relative_sync_phrase(last_dt, now=now),
                "sync_health_detail": (
                    {
                        "records_processed": processed,
                        "records_failed": failed,
                        "failure_reasons": reasons,
                    }
                    if failed or status == ConnectionStatus.CONNECTED_ISSUES.value
                    else None
                ),
                "sync_health_line": sync_health_line(
                    processed=processed, failed=failed, failure_reasons=reasons
                ),
                "mapping_summary": (
                    f"Mapping: {INTEGRATION_DISPLAY.get(name, name)} deal stages → "
                    "SalesNest readiness context"
                ),
                "field_mappings": ov.get("field_mappings") or DEFAULT_FIELD_MAPPINGS.get(name, []),
                "sync_log": log,
            }
        )
    return cards


def integrations_tab_payload(
    db: Session,
    *,
    group: Organization,
    units: list[Organization],
    state: dict[str, Any],
) -> dict[str, Any]:
    live = _from_crm_rows(db, group, units, state)
    names = {c["name"] for c in live}
    catalog = _catalog_cards(state, names)
    integrations = live + catalog
    connected = [
        i for i in integrations if i["connection_status"] != ConnectionStatus.DISCONNECTED.value
    ]
    return {
        "integrations": integrations,
        "has_any_connected": len(connected) > 0,
        "empty_cta": (
            "Connect HubSpot or Salesforce to feed real deal and objection data "
            "into Company DNA and rep readiness scoring."
        ),
    }
