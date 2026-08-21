"""Computed CRM integration analytics (ported from frontend)."""

from __future__ import annotations

from typing import Literal, Optional

from app.features.hatch_admin.admin_analytics_schemas import (
    ConnectionHealthBucket,
    ConnectionHealthItem,
    CrmSyncSummaryResponse,
)
from app.features.hatch_admin.monitoring_schemas import (
    CrmIntegrationsAnalyticsResponse,
    IntegrationConnectionRow,
)

ConnectionHealth = Literal["healthy", "warning", "error", "inactive"]

_HEALTH_ORDER: list[ConnectionHealth] = ["error", "warning", "healthy", "inactive"]
_HEALTH_LABELS: dict[ConnectionHealth, str] = {
    "error": "Needs attention",
    "warning": "Degraded",
    "healthy": "Healthy",
    "inactive": "Inactive",
}


def classify_connection(c: IntegrationConnectionRow) -> ConnectionHealth:
    status = (c.status or "").lower()
    sync_status = (c.last_sync_status or "").lower()
    has_error = bool((c.last_sync_error or "").strip())

    if (
        status in ("error", "failed")
        or sync_status in ("failed", "error")
        or has_error
    ):
        return "error"
    if status in ("connected", "syncing", "active"):
        if sync_status in ("failed", "partial"):
            return "warning"
        return "healthy"
    if status in ("disconnected", "inactive"):
        return "inactive"
    return "warning"


def connection_detail(c: IntegrationConnectionRow) -> str:
    if (c.last_sync_error or "").strip():
        return c.last_sync_error.strip()
    if c.kind == "crm":
        deals = c.last_sync_deals_count or 0
        objections = c.last_sync_objections_count or 0
        if deals > 0 or objections > 0:
            return f"{deals} deals · {objections} objections in Company DNA"
    if (c.last_sync_status or "").strip():
        return c.last_sync_status.strip()
    return "No sync history yet"


def build_crm_sync_summary(data: CrmIntegrationsAnalyticsResponse) -> CrmSyncSummaryResponse:
    buckets = build_connection_health_buckets(data.connections)
    healthy = next((b.count for b in buckets if b.health == "healthy"), 0)

    return CrmSyncSummaryResponse(
        connected_crms=data.connected_crms,
        connected_workspaces=data.connected_workspaces,
        deals_in_dna=data.deals_in_dna,
        objections_in_dna=data.objections_in_dna,
        sync_errors=data.sync_errors,
        sync_success_rate=data.sync_success_rate,
        workspace_sync_runs=data.workspace_sync_runs,
        workspace_events_ingested=data.workspace_events_ingested,
        total_connections=len(data.connections),
        healthy_connections=healthy,
        problem_connections=len(data.connections) - healthy,
    )


def build_connection_health_buckets(
    connections: list[IntegrationConnectionRow],
) -> list[ConnectionHealthBucket]:
    grouped: dict[ConnectionHealth, ConnectionHealthBucket] = {
        health: ConnectionHealthBucket(
            health=health,
            label=_HEALTH_LABELS[health],
            count=0,
            connections=[],
        )
        for health in _HEALTH_ORDER
    }

    for idx, c in enumerate(connections):
        health = classify_connection(c)
        bucket = grouped[health]
        bucket.count += 1
        bucket.connections.append(
            ConnectionHealthItem(
                key=f"{c.kind}-{c.provider}-{idx}",
                kind="CRM" if c.kind == "crm" else "Workspace",
                provider=c.provider,
                status=c.status,
                detail=connection_detail(c),
            )
        )

    return [grouped[h] for h in _HEALTH_ORDER if grouped[h].count > 0]
