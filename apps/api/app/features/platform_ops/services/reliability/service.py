from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.reliability import (
    AuditLogListResponse,
    AuditLogOut,
    ErrorDiagnosticsOut,
    ErrorRouteOut,
    ErrorRouteTrendPoint,
    FeatureFlagListResponse,
    FeatureFlagOut,
    FeatureFlagToggleOut,
    HealthComponentOut,
    HealthConsoleOut,
    ReliabilityOverviewOut,
    TraceDetailOut,
    TraceEventOut,
    TraceSearchOut,
    TraceSummaryOut,
)
from app.features.platform_ops.services.reliability import repository

DEFAULT_FEATURE_FLAGS = repository.DEFAULT_FEATURE_FLAGS


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _derive_overall_status(*statuses: str) -> str:
    if any(status == "down" for status in statuses):
        return "down"
    if any(status == "degraded" for status in statuses):
        return "degraded"
    if all(status == "healthy" for status in statuses):
        return "healthy"
    return "unknown"


async def get_overview(
    db: AsyncSession,
    *,
    include_db_latency: bool = True,
) -> ReliabilityOverviewOut:
    await repository.ensure_schema(db)
    await db.commit()
    db_latency_ms = await repository.measure_db_latency(db) if include_db_latency else 0
    queue = await repository.get_queue_stats(db)
    integrations = await repository.get_integration_stats(db)
    critical_audit = await repository.count_critical_audit_7d(db)
    flags = await _merged_feature_flags(db)

    db_status = "healthy" if db_latency_ms < 500 else "degraded"
    queue_status = (
        "degraded"
        if (queue.get("stalled_count") or 0) > 0 or (queue.get("failed_24h") or 0) >= 10
        else "healthy"
    )
    integration_status = "degraded" if (integrations.get("error_count") or 0) > 0 else "healthy"

    overall = _derive_overall_status(db_status, queue_status, integration_status)
    open_incidents = (queue.get("failed_24h") or 0) + (integrations.get("error_count") or 0)
    disabled_flags = sum(1 for flag in flags if not flag.enabled)

    return ReliabilityOverviewOut(
        overall_status=overall,
        open_incidents=open_incidents,
        failed_jobs_24h=queue.get("failed_24h") or 0,
        integration_errors=integrations.get("error_count") or 0,
        critical_audit_7d=critical_audit,
        disabled_flags=disabled_flags,
        db_latency_ms=db_latency_ms,
    )


async def get_health_console(db: AsyncSession) -> HealthConsoleOut:
    await repository.ensure_schema(db)
    await db.commit()
    checked_at = _now()
    db_latency_ms = await repository.measure_db_latency(db)
    queue = await repository.get_queue_stats(db)
    integrations = await repository.get_integration_stats(db)

    db_status = "down" if db_latency_ms > 2000 else "healthy" if db_latency_ms < 500 else "degraded"
    stalled = queue.get("stalled_count") or 0
    failed_24h = queue.get("failed_24h") or 0
    queued = queue.get("queued_count") or 0
    running = queue.get("running_count") or 0

    if stalled > 0 or failed_24h >= 20:
        worker_status = "degraded"
    elif running >= 100:
        worker_status = "degraded"
    else:
        worker_status = "healthy"

    queue_status = "degraded" if stalled > 0 or queued > 200 else "healthy"
    integration_errors = integrations.get("error_count") or 0
    integration_status = "degraded" if integration_errors > 0 else "healthy"

    components = [
        HealthComponentOut(
            component="api",
            status="healthy",
            message="Operations API is responding",
            metric_label="Service",
            metric_value="salesnest-api",
            checked_at=checked_at,
        ),
        HealthComponentOut(
            component="database",
            status=db_status,
            message="PostgreSQL connectivity",
            metric_label="Latency",
            metric_value=f"{db_latency_ms}ms",
            checked_at=checked_at,
        ),
        HealthComponentOut(
            component="queue",
            status=queue_status,
            message="module_jobs queue depth",
            metric_label="Queued",
            metric_value=str(queued),
            checked_at=checked_at,
        ),
        HealthComponentOut(
            component="worker",
            status=worker_status,
            message="Background job workers",
            metric_label="Running / stalled",
            metric_value=f"{running} / {stalled}",
            checked_at=checked_at,
        ),
        HealthComponentOut(
            component="integrations",
            status=integration_status,
            message="CRM and workspace connections",
            metric_label="Sync errors",
            metric_value=str(integration_errors),
            checked_at=checked_at,
        ),
    ]

    return HealthConsoleOut(
        components=components,
        overall_status=_derive_overall_status(*(c.status for c in components)),
    )


async def get_error_diagnostics(
    db: AsyncSession,
    *,
    organization_id: Optional[str] = None,
    limit: int = 50,
) -> ErrorDiagnosticsOut:
    rows = await repository.list_error_routes(db, organization_id=organization_id, limit=limit)
    items: List[ErrorRouteOut] = []
    for row in rows:
        trend_rows = await repository.get_route_trend(
            db,
            route_key=row["route_key"],
            route_kind=row["route_kind"],
            organization_id=str(row["organization_id"]) if row.get("organization_id") else None,
        )
        items.append(
            ErrorRouteOut(
                route_key=row["route_key"],
                route_label=row["route_label"],
                route_kind=row["route_kind"],
                organization_id=row.get("organization_id"),
                organization_name=row.get("organization_name"),
                errors_24h=row.get("errors_24h") or 0,
                errors_7d=row.get("errors_7d") or 0,
                last_error_at=row.get("last_error_at"),
                last_error_message=row.get("last_error_message"),
                trend=[ErrorRouteTrendPoint(**point) for point in trend_rows],
            )
        )
    return ErrorDiagnosticsOut(items=items, total=len(items))


async def search_traces(
    db: AsyncSession,
    *,
    search: str,
    limit: int = 20,
) -> TraceSearchOut:
    if not search.strip():
        return TraceSearchOut(items=[], total=0)
    rows, total = await repository.search_traces(db, search=search, limit=limit)
    items = [
        TraceSummaryOut(
            correlation_id=row["correlation_id"],
            event_count=row["event_count"],
            first_seen_at=row["first_seen_at"],
            last_seen_at=row["last_seen_at"],
            organization_name=row.get("organization_name"),
            preview=row.get("preview") or "",
        )
        for row in rows
    ]
    return TraceSearchOut(items=items, total=total)


async def get_trace_detail(db: AsyncSession, correlation_id: str) -> TraceDetailOut:
    rows = await repository.get_trace_detail(db, correlation_id)
    events = [
        TraceEventOut(
            source=row["source"],
            event_id=row["event_id"],
            title=row["title"],
            status=row.get("status"),
            organization_id=row.get("organization_id"),
            organization_name=row.get("organization_name"),
            message=row.get("message"),
            occurred_at=row["occurred_at"],
            metadata=row.get("metadata") or {},
        )
        for row in rows
    ]
    return TraceDetailOut(correlation_id=correlation_id, events=events)


async def list_audit_logs(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 20,
    category: Optional[str] = None,
    search: Optional[str] = None,
) -> AuditLogListResponse:
    rows, total = await repository.list_audit_logs(
        db, page=page, limit=limit, category=category, search=search
    )
    items = [
        AuditLogOut(
            id=row["id"],
            action=row["action"],
            category=row["category"],
            actor_profile_id=row.get("actor_profile_id"),
            actor_name=row.get("actor_name"),
            target_id=row.get("target_id"),
            organization_id=row.get("organization_id"),
            organization_name=row.get("organization_name"),
            ip_address=row.get("ip_address"),
            metadata=row.get("metadata") or {},
            details=row.get("details") or {},
            created_at=row["created_at"],
        )
        for row in rows
    ]
    return AuditLogListResponse(items=items, total=total, page=page, limit=limit)


async def _merged_feature_flags(db: AsyncSession) -> List[FeatureFlagOut]:
    stored = await repository.list_feature_flags(db)
    stored_by_key = {(row["flag_key"], row.get("organization_id")): row for row in stored}

    job_sources = await db.execute(
        text(
            """
            SELECT DISTINCT source AS flag_key
            FROM module_jobs
            WHERE source IS NOT NULL AND source <> ''
            ORDER BY source
            """
        )
    )
    dynamic_keys = {row["flag_key"] for row in job_sources.mappings().all()}
    defaults = {item["flag_key"]: item for item in DEFAULT_FEATURE_FLAGS}

    for key in dynamic_keys:
        if key not in defaults:
            defaults[key] = {
                "flag_key": key,
                "label": key.replace("_", " ").title(),
                "description": f"Workflow source: {key}",
            }

    merged: List[FeatureFlagOut] = []
    for item in defaults.values():
        stored_row = stored_by_key.get((item["flag_key"], None))
        if stored_row:
            merged.append(
                FeatureFlagOut(
                    id=stored_row.get("id"),
                    flag_key=stored_row["flag_key"],
                    label=stored_row["label"],
                    description=stored_row.get("description"),
                    scope="global",
                    enabled=stored_row["enabled"],
                    updated_at=stored_row.get("updated_at"),
                )
            )
        else:
            merged.append(
                FeatureFlagOut(
                    flag_key=item["flag_key"],
                    label=item["label"],
                    description=item.get("description"),
                    scope="global",
                    enabled=True,
                )
            )

    for row in stored:
        if row.get("organization_id"):
            merged.append(
                FeatureFlagOut(
                    id=row.get("id"),
                    flag_key=row["flag_key"],
                    label=row["label"],
                    description=row.get("description"),
                    scope="organization",
                    organization_id=row.get("organization_id"),
                    organization_name=row.get("organization_name"),
                    enabled=row["enabled"],
                    updated_at=row.get("updated_at"),
                )
            )

    merged.sort(key=lambda flag: (flag.scope != "global", flag.label))
    return merged


async def list_feature_flags(db: AsyncSession) -> FeatureFlagListResponse:
    await repository.ensure_schema(db)
    await db.commit()
    items = await _merged_feature_flags(db)
    return FeatureFlagListResponse(items=items)


async def toggle_feature_flag(
    db: AsyncSession,
    *,
    flag_key: str,
    enabled: bool,
    organization_id: Optional[str] = None,
) -> FeatureFlagToggleOut:
    await repository.ensure_schema(db)
    await db.commit()
    defaults = {item["flag_key"]: item for item in DEFAULT_FEATURE_FLAGS}
    meta = defaults.get(flag_key)
    if not meta:
        meta = {
            "flag_key": flag_key,
            "label": flag_key.replace("_", " ").title(),
            "description": f"Workflow kill switch for {flag_key}",
        }
    row = await repository.upsert_feature_flag(
        db,
        flag_key=flag_key,
        label=meta["label"],
        description=meta.get("description"),
        enabled=enabled,
        organization_id=organization_id,
    )
    await db.commit()
    return FeatureFlagToggleOut(
        flag=FeatureFlagOut(
            id=row.get("id"),
            flag_key=row["flag_key"],
            label=row["label"],
            description=row.get("description"),
            scope=row["scope"],
            organization_id=row.get("organization_id"),
            organization_name=row.get("organization_name"),
            enabled=row["enabled"],
            updated_at=row.get("updated_at"),
        )
    )
