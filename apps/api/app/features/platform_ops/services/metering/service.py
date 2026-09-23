from __future__ import annotations

from collections import defaultdict
from typing import Dict, List, Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.metering import (
    AnomaliesResponse,
    ApiSourceOut,
    CostBreakdownResponse,
    MeteringOverviewOut,
    OrgMeteringDetailOut,
    OrgMeteringListResponse,
    OrgMeteringOut,
    TimeSeriesResponse,
    TopOrgSpendOut,
    WorkflowBreakdownResponse,
    WorkflowDailyPointOut,
    WorkflowKey,
    WorkflowTimeSeriesResponse,
)
from app.features.platform_ops.services.metering import metrics, pricing, repository


async def _load_org_map(db: AsyncSession, *, organization_id: Optional[str] = None, days: int = 90):
    rows = await repository.fetch_usage_rows(db, organization_id=organization_id, days=days)
    return metrics.aggregate_usage_rows(rows)


async def get_overview(db: AsyncSession, *, days: int = 90) -> MeteringOverviewOut:
    org_map = await _load_org_map(db, days=days)
    anomalies = metrics.detect_anomalies(org_map)

    org_items = [
        metrics.build_org_metering(
            org_id, bucket, anomalies=[a for a in anomalies if str(a.organization_id) == org_id]
        )
        for org_id, bucket in org_map.items()
    ]

    total_cents = sum(i.total_cost_cents for i in org_items)
    mtd_cents = sum(i.mtd_cost_cents for i in org_items)
    top = max(org_items, key=lambda o: o.mtd_cost_cents, default=None)

    orgs_with_usage = sum(1 for i in org_items if i.total_cost_cents > 0)
    orgs_in_overage = sum(1 for i in org_items if i.quota.status == "overage")
    orgs_near_quota = sum(1 for i in org_items if i.quota.status == "warning")

    directory, org_count = await repository.fetch_org_directory(db, page=1, limit=1)

    return MeteringOverviewOut(
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        mtd_cost_cents=mtd_cents,
        mtd_cost_usd=pricing.cents_to_usd(mtd_cents),
        total_tokens=sum(i.token_count for i in org_items),
        total_events=sum(i.event_count for i in org_items),
        org_count=org_count,
        orgs_with_usage=orgs_with_usage,
        orgs_in_overage=orgs_in_overage,
        orgs_near_quota=orgs_near_quota,
        active_anomalies=len(anomalies),
        top_spending_org=top.organization_name if top else None,
        top_spending_org_cost_usd=top.mtd_cost_usd if top else 0,
        avg_cost_per_org_usd=pricing.cents_to_usd(mtd_cents // max(orgs_with_usage, 1)),
    )


async def list_org_metering(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 20,
    search: Optional[str] = None,
    quota_status: Optional[str] = None,
) -> OrgMeteringListResponse:
    org_map = await _load_org_map(db, days=90)
    anomalies = metrics.detect_anomalies(org_map)
    anomaly_counts = {}
    for a in anomalies:
        if a.organization_id:
            key = str(a.organization_id)
            anomaly_counts[key] = anomaly_counts.get(key, 0) + 1

    items: List[OrgMeteringOut] = []
    for org_id, bucket in org_map.items():
        item = metrics.build_org_metering(org_id, bucket)
        item.anomaly_count = anomaly_counts.get(org_id, 0)
        items.append(item)

    # Include orgs with zero usage from directory
    directory, total_orgs = await repository.fetch_org_directory(
        db, page=1, limit=500, search=search
    )
    existing = {str(i.organization_id) for i in items}
    for org in directory:
        oid = str(org["organization_id"])
        if oid in existing:
            continue
        quota = pricing.build_quota_status(org.get("plan_type") or "free", 0)
        items.append(
            OrgMeteringOut(
                organization_id=org["organization_id"],
                organization_name=org["organization_name"],
                industry=org.get("industry"),
                plan_type=org.get("plan_type") or "free",
                quota=quota,
            )
        )

    if search:
        needle = search.lower()
        items = [i for i in items if needle in i.organization_name.lower()]

    if quota_status:
        items = [i for i in items if i.quota.status == quota_status]

    items.sort(key=lambda i: i.mtd_cost_cents, reverse=True)
    total = len(items)
    offset = (page - 1) * limit
    page_items = items[offset : offset + limit]

    return OrgMeteringListResponse(items=page_items, total=total, page=page, limit=limit)


async def get_org_metering(db: AsyncSession, org_id: UUID) -> Optional[OrgMeteringDetailOut]:
    meta = await repository.fetch_org_meta(db, str(org_id))
    if not meta:
        return None

    org_map = await _load_org_map(db, organization_id=str(org_id), days=90)
    bucket = org_map.get(str(org_id))
    if not bucket:
        bucket = {
            "meta": meta,
            "workflows": {},
            "daily": {},
            "total_cost_cents": 0,
            "mtd_cost_cents": 0,
            "total_tokens": 0,
            "total_events": 0,
        }

    all_anomalies = metrics.detect_anomalies(org_map)
    org_anomalies = [a for a in all_anomalies if a.organization_id == org_id]
    base = metrics.build_org_metering(str(org_id), bucket, anomalies=org_anomalies)

    return OrgMeteringDetailOut(
        **base.model_dump(),
        daily_spend=metrics.build_daily_points(bucket.get("daily") or {}),
        anomalies=org_anomalies,
    )


async def get_workflow_breakdown(db: AsyncSession) -> WorkflowBreakdownResponse:
    org_map = await _load_org_map(db, days=90)
    items = metrics.aggregate_workflow_totals(org_map)
    total_cents = sum(i.cost_cents for i in items)
    return WorkflowBreakdownResponse(
        items=items,
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
    )


async def get_time_series(
    db: AsyncSession,
    *,
    organization_id: Optional[UUID] = None,
    days: int = 30,
) -> TimeSeriesResponse:
    org_map = await _load_org_map(
        db,
        organization_id=str(organization_id) if organization_id else None,
        days=days,
    )

    if organization_id:
        bucket = org_map.get(str(organization_id), {})
        points = metrics.build_daily_points(bucket.get("daily") or {})
        meta = bucket.get("meta") or {}
        org_name = meta.get("organization_name")
    else:
        points = metrics.aggregate_platform_daily(org_map)
        org_name = None

    total_cents = sum(p.cost_cents for p in points)
    return TimeSeriesResponse(
        points=points,
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        organization_id=organization_id,
        organization_name=org_name,
    )


async def get_anomalies(db: AsyncSession, limit: int = 50) -> AnomaliesResponse:
    org_map = await _load_org_map(db, days=90)
    items = metrics.detect_anomalies(org_map)[:limit]
    return AnomaliesResponse(items=items, total=len(items))


async def get_cost_breakdown(db: AsyncSession, *, days: int = 90) -> CostBreakdownResponse:
    org_map = await _load_org_map(db, days=days)
    return _cost_breakdown_from_map(org_map, days=days)


def _overview_from_map(org_map: dict, *, org_count: int) -> MeteringOverviewOut:
    anomalies = metrics.detect_anomalies(org_map)
    org_items = [
        metrics.build_org_metering(
            org_id, bucket, anomalies=[a for a in anomalies if str(a.organization_id) == org_id]
        )
        for org_id, bucket in org_map.items()
    ]
    total_cents = sum(i.total_cost_cents for i in org_items)
    mtd_cents = sum(i.mtd_cost_cents for i in org_items)
    top = max(org_items, key=lambda o: o.mtd_cost_cents, default=None)
    orgs_with_usage = sum(1 for i in org_items if i.total_cost_cents > 0)
    orgs_in_overage = sum(1 for i in org_items if i.quota.status == "overage")
    orgs_near_quota = sum(1 for i in org_items if i.quota.status == "warning")
    return MeteringOverviewOut(
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        mtd_cost_cents=mtd_cents,
        mtd_cost_usd=pricing.cents_to_usd(mtd_cents),
        total_tokens=sum(i.token_count for i in org_items),
        total_events=sum(i.event_count for i in org_items),
        org_count=org_count,
        orgs_with_usage=orgs_with_usage,
        orgs_in_overage=orgs_in_overage,
        orgs_near_quota=orgs_near_quota,
        active_anomalies=len(anomalies),
        top_spending_org=top.organization_name if top else None,
        top_spending_org_cost_usd=top.mtd_cost_usd if top else 0,
        avg_cost_per_org_usd=pricing.cents_to_usd(mtd_cents // max(orgs_with_usage, 1)),
    )


def _time_series_from_map(org_map: dict) -> TimeSeriesResponse:
    points = metrics.aggregate_platform_daily(org_map)
    total_cents = sum(p.cost_cents for p in points)
    return TimeSeriesResponse(
        points=points,
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        organization_id=None,
        organization_name=None,
    )


def _cost_breakdown_from_map(org_map: dict, *, days: int) -> CostBreakdownResponse:
    workflow_items = metrics.aggregate_workflow_totals(org_map)
    top_orgs = metrics.top_orgs_by_workflow(org_map, limit=3)
    total_cents = sum(i.cost_cents for i in workflow_items)
    total_events = sum(i.event_count for i in workflow_items)
    total_tokens = sum(i.token_count for i in workflow_items)

    measured_by_wf: Dict[str, int] = defaultdict(int)
    fixed_by_wf: Dict[str, int] = defaultdict(int)
    for bucket in org_map.values():
        for wf, data in (bucket.get("workflows") or {}).items():
            measured_by_wf[wf] += data.get("measured_tokens") or 0
            fixed_by_wf[wf] += data.get("fixed_cost_cents") or 0

    all_workflows: List[WorkflowKey] = list(pricing.WORKFLOW_LABELS.keys())  # type: ignore
    by_key = {i.workflow: i for i in workflow_items}

    items: List[ApiSourceOut] = []
    for wf in all_workflows:
        data = by_key.get(wf)
        event_count = data.event_count if data else 0
        token_count = data.token_count if data else 0
        cost_cents = data.cost_cents if data else 0
        fixed = fixed_by_wf.get(wf, 0)
        variable = max(0, cost_cents - fixed)
        top = [
            TopOrgSpendOut(
                organization_id=o["organization_id"],
                organization_name=o["organization_name"],
                cost_cents=o["cost_cents"],
                cost_usd=pricing.cents_to_usd(o["cost_cents"]),
                event_count=o["event_count"],
                token_count=o["token_count"],
            )
            for o in top_orgs.get(wf, [])
        ]
        items.append(
            ApiSourceOut(
                workflow=wf,
                label=pricing.workflow_label(wf),
                description=pricing.workflow_description(wf),
                provider=pricing.workflow_provider(wf),
                source_tables=pricing.workflow_source_tables(wf),
                cost_model=pricing.cost_model_for_workflow(wf),
                rate_cents_per_1k=pricing.workflow_rate_cents_per_1k(wf),
                event_count=event_count,
                token_count=token_count,
                measured_token_count=measured_by_wf.get(wf, 0),
                fixed_cost_cents=fixed,
                variable_cost_cents=variable,
                cost_cents=cost_cents,
                cost_usd=pricing.cents_to_usd(cost_cents),
                pct_of_total=pricing.pct_of_total(cost_cents, total_cents),
                top_orgs=top,
                active=event_count > 0 or cost_cents > 0,
            )
        )
    items.sort(key=lambda i: i.cost_cents, reverse=True)
    return CostBreakdownResponse(
        items=items,
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        total_events=total_events,
        total_tokens=total_tokens,
        period_days=days,
    )


async def load_command_center_metering_pack(db: AsyncSession, *, days: int = 30) -> dict:
    """One usage-row scan → overview + series + breakdown + anomalies (CC hot path)."""
    org_map = await _load_org_map(db, days=days)
    _directory, org_count = await repository.fetch_org_directory(db, page=1, limit=1)
    anomalies = metrics.detect_anomalies(org_map)
    return {
        "overview": _overview_from_map(org_map, org_count=org_count),
        "series": _time_series_from_map(org_map),
        "breakdown": _cost_breakdown_from_map(org_map, days=days),
        "anomalies": AnomaliesResponse(items=anomalies[:12], total=len(anomalies)),
    }


async def get_workflow_time_series(
    db: AsyncSession,
    *,
    organization_id: Optional[UUID] = None,
    days: int = 30,
) -> WorkflowTimeSeriesResponse:
    org_id_str = str(organization_id) if organization_id else None
    org_map = await _load_org_map(db, organization_id=org_id_str, days=days)

    org_name = None
    if org_id_str:
        bucket = org_map.get(org_id_str, {})
        org_name = (bucket.get("meta") or {}).get("organization_name")

    points_raw, workflow_keys = metrics.aggregate_workflow_daily(
        org_map, organization_id=org_id_str
    )
    workflow_items = metrics.aggregate_workflow_totals(org_map)
    key_set = set(workflow_keys)
    wf_out = [w for w in workflow_items if w.workflow in key_set] if key_set else workflow_items

    points = [
        WorkflowDailyPointOut(
            date=p["date"],
            cost_cents=p["cost_cents"],
            cost_usd=pricing.cents_to_usd(p["cost_cents"]),
            event_count=p.get("event_count", 0),
            token_count=p.get("token_count", 0),
            workflows=p.get("workflows") or {},
        )
        for p in points_raw
    ]
    total_cents = sum(p.cost_cents for p in points)

    return WorkflowTimeSeriesResponse(
        points=points,
        workflows=wf_out,
        workflow_keys=workflow_keys,  # type: ignore[arg-type]
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        organization_id=organization_id,
        organization_name=org_name,
    )
