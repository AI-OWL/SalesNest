"""CRM & Integrations tab builders."""

from __future__ import annotations

from typing import Any
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models.organizations import Organization

from .algorithms import relative_sync_phrase, sync_health_line, utcnow
from .types import (
    DEFAULT_FIELD_MAPPINGS,
    INTEGRATION_DISPLAY,
    ConnectionStatus,
    IntegrationName,
)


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

        last = ov.get("last_sync_at")
        if not last and getattr(row, "last_sync_at", None):
            last = row.last_sync_at.isoformat() if hasattr(row.last_sync_at, "isoformat") else None
        last_dt = None
        if isinstance(last, str):
            from .algorithms import parse_iso

            last_dt = parse_iso(last)

        row_status = (getattr(row, "status", None) or "").lower()
        sync_status = (getattr(row, "last_sync_status", None) or "").lower()
        if ov.get("disconnected") or row_status == "disconnected":
            status = ConnectionStatus.DISCONNECTED.value
        elif row_status == "error" or sync_status in {"failed", "partial"}:
            status = ConnectionStatus.CONNECTED_ISSUES.value
        elif row_status in {"connected", "syncing"}:
            status = ConnectionStatus.CONNECTED_HEALTHY.value
        else:
            status = ov.get("connection_status") or ConnectionStatus.DISCONNECTED.value

        processed = int(
            ov.get("records_processed")
            if ov.get("records_processed") is not None
            else (getattr(row, "last_sync_leads_count", None) or 0)
        )
        failed = int(ov.get("records_failed") or (1 if sync_status == "failed" else 0))
        reasons = list(ov.get("failure_reasons") or [])
        if not reasons and getattr(row, "last_sync_error", None):
            reasons = [str(row.last_sync_error)]
        mappings = ov.get("field_mappings") or DEFAULT_FIELD_MAPPINGS.get(name, [])
        log = ov.get("sync_log") if isinstance(ov.get("sync_log"), list) else []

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
        log = ov.get("sync_log") if isinstance(ov.get("sync_log"), list) else []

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
