from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.dashboard import (
    DashboardKpiOut,
    DashboardOverviewOut,
    HealthSegmentPointOut,
    KpiDetailItemOut,
    KpiDetailOut,
    KpiRecommendedActionOut,
    MonthlyActivityPointOut,
    RecentActivityOut,
    WeeklyEngagementPointOut,
)
from app.features.platform_ops.services.dashboard import repository
from app.features.platform_ops.services.engagement import metrics as engagement_metrics
from app.features.platform_ops.services.engagement import repository as engagement_repository
from app.features.platform_ops.services.generation import get_overview as get_generation_overview
from app.features.platform_ops.services.generation import repository as generation_repository
from app.features.platform_ops.services.metering import get_overview as get_metering_overview
from app.features.platform_ops.services.metering import metrics as metering_metrics
from app.features.platform_ops.services.metering import repository as metering_repository
from app.features.platform_ops.services.reliability import get_overview as get_reliability_overview
from app.features.platform_ops.services.support import metrics as support_metrics
from app.features.platform_ops.services.support import repository as support_repository
from app.features.platform_ops.services.support.service import RESOLVED_STATUSES

VALID_KPI_KEYS = {
    "active_clients",
    "at_risk_clients",
    "open_incidents",
    "platform_wau",
}

# Short TTL so login + nav back to Home stay snappy without stale ops data.
_OVERVIEW_CACHE_TTL_SEC = 90.0
_overview_cache: tuple[float, DashboardOverviewOut] | None = None


def _trend(current: int, previous: int) -> tuple[str, int | None]:
    if previous == 0:
        if current > 0:
            return "up", 100
        return "flat", 0
    pct = round(((current - previous) / previous) * 100)
    if pct > 0:
        return "up", pct
    if pct < 0:
        return "down", abs(pct)
    return "flat", 0


def _severity_from_risk(risk_level: str) -> str:
    if risk_level == "critical":
        return "urgent"
    if risk_level == "at_risk":
        return "high"
    if risk_level == "watch":
        return "medium"
    return "low"


def _severity_from_priority(priority: str) -> str:
    mapping = {"urgent": "urgent", "high": "high", "medium": "medium", "low": "low"}
    return mapping.get(priority, "medium")


async def get_overview(db: AsyncSession) -> DashboardOverviewOut:
    """Build overview on a single DB session.

    Supabase session pooler caps ~15 clients. Parallel AsyncSessions here previously
    exhausted the pool (EMAXCONNSESSION). Cache + lighter queries keep this fast.
    """
    global _overview_cache
    now = time.monotonic()
    if _overview_cache and (now - _overview_cache[0]) < _OVERVIEW_CACHE_TTL_SEC:
        return _overview_cache[1]

    engagement_rows, total_orgs = await engagement_repository.fetch_org_engagement_rows(
        db, page=1, limit=150
    )
    org_items = [engagement_metrics.build_org_engagement(row) for row in engagement_rows]

    metering = await get_metering_overview(db, days=30)
    support_overview = await support_service_get_overview(db)
    generation = await get_generation_overview(db)
    reliability = await get_reliability_overview(db, include_db_latency=False)

    at_risk = sum(1 for item in org_items if item.risk_level in ("at_risk", "critical"))
    healthy = sum(1 for item in org_items if item.risk_level == "healthy")
    platform_wau = sum(item.activity.wau for item in org_items)
    prev_wau_total = sum((row.get("prev_wau") or 0) for row in engagement_rows)
    wau_trend_dir, wau_trend_pct = _trend(platform_wau, prev_wau_total)

    open_incidents = (
        support_overview.open_tickets
        + generation.failed_jobs
        + generation.stalled_jobs
        + reliability.integration_errors
    )

    client_growth_pct = await repository.fetch_client_growth_trend(db)
    growth_dir = "up" if client_growth_pct > 0 else "down" if client_growth_pct < 0 else "flat"

    kpis: List[DashboardKpiOut] = [
        DashboardKpiOut(
            key="active_clients",
            label="Active clients",
            value=str(total_orgs),
            hint=f"{healthy} healthy · {at_risk} need attention",
            trend_direction=growth_dir,
            trend_pct=abs(client_growth_pct) if client_growth_pct else None,
            badge=f"+{client_growth_pct}%" if client_growth_pct > 0 else None,
        ),
        DashboardKpiOut(
            key="at_risk_clients",
            label="At-risk clients",
            value=str(at_risk),
            hint="Based on login, completion, and adoption signals",
            trend_direction="down" if at_risk == 0 else "up",
            badge="Needs outreach" if at_risk > 0 else None,
            alert=at_risk > 0,
        ),
        DashboardKpiOut(
            key="open_incidents",
            label="Open incidents",
            value=str(open_incidents),
            hint=f"{support_overview.open_tickets} support · {generation.failed_jobs} failed jobs",
            trend_direction="down" if open_incidents == 0 else "up",
            badge="Action needed" if open_incidents > 0 else None,
            alert=open_incidents > 0,
        ),
        DashboardKpiOut(
            key="platform_wau",
            label="Platform WAU",
            value=str(platform_wau),
            hint=f"API spend MTD ${metering.mtd_cost_usd:,.2f}",
            trend_direction=wau_trend_dir,
            trend_pct=wau_trend_pct,
        ),
    ]

    monthly_rows = await repository.fetch_monthly_activity(db)
    weekly_rows = await repository.fetch_weekly_engagement(db)
    recent_rows = await repository.fetch_recent_activity(db)

    segment_labels = {
        "healthy": "Healthy",
        "watch": "Watch",
        "at_risk": "At risk",
        "critical": "Critical",
    }
    segment_counts: dict[str, int] = {}
    for item in org_items:
        segment_counts[item.risk_level] = segment_counts.get(item.risk_level, 0) + 1

    health_segments = [
        HealthSegmentPointOut(
            segment=segment,
            label=segment_labels.get(segment, segment),
            count=count,
        )
        for segment, count in segment_counts.items()
        if count > 0
    ]

    system_status = reliability.overall_status
    if system_status == "healthy" and open_incidents > 5:
        system_status = "degraded"

    overview = DashboardOverviewOut(
        kpis=kpis,
        monthly_activity=[MonthlyActivityPointOut(**row) for row in monthly_rows],
        weekly_engagement=[WeeklyEngagementPointOut(**row) for row in weekly_rows],
        health_segments=health_segments,
        recent_activity=[RecentActivityOut(**row) for row in recent_rows],
        system_status=system_status,
        generated_at=datetime.now(timezone.utc),
    )
    _overview_cache = (time.monotonic(), overview)
    return overview


async def support_service_get_overview(db: AsyncSession):
    from app.features.platform_ops.services.support import service as support_service

    return await support_service.get_overview(db)


async def get_kpi_detail(db: AsyncSession, key: str) -> Optional[KpiDetailOut]:
    if key not in VALID_KPI_KEYS:
        return None

    if key == "active_clients":
        return await _active_clients_detail(db)
    if key == "at_risk_clients":
        return await _at_risk_clients_detail(db)
    if key == "open_incidents":
        return await _open_incidents_detail(db)
    return await _platform_wau_detail(db)


async def _active_clients_detail(db: AsyncSession) -> KpiDetailOut:
    engagement_rows, total_orgs = await engagement_repository.fetch_org_engagement_rows(
        db, page=1, limit=500
    )
    org_items = [engagement_metrics.build_org_engagement(row) for row in engagement_rows]

    segment_labels = {
        "healthy": "Healthy clients",
        "watch": "Watch list",
        "at_risk": "At-risk clients",
        "critical": "Critical clients",
    }
    segment_hrefs = {
        "healthy": "/dashboard/engagement?health=healthy",
        "watch": "/dashboard/engagement?risk_level=watch",
        "at_risk": "/dashboard/engagement?risk_level=at_risk",
        "critical": "/dashboard/engagement?risk_level=critical",
    }
    segment_counts: dict[str, int] = {}
    for item in org_items:
        segment_counts[item.risk_level] = segment_counts.get(item.risk_level, 0) + 1

    items: List[KpiDetailItemOut] = [
        KpiDetailItemOut(
            id=f"segment:{segment}",
            category="client",
            title=f"{segment_labels.get(segment, segment)} ({count})",
            description=f"{count} client{'s' if count != 1 else ''} in this health band",
            severity=_severity_from_risk(segment),
            action_label="View clients",
            href=segment_hrefs.get(segment, "/dashboard/clients"),
        )
        for segment, count in sorted(
            segment_counts.items(),
            key=lambda entry: entry[1],
            reverse=True,
        )
    ]

    recent_rows = await repository.fetch_recent_clients(db, limit=8)
    for row in recent_rows:
        items.append(
            KpiDetailItemOut(
                id=f"client:{row['id']}",
                category="client",
                title=row["organization_name"],
                description=f"New client · {row.get('industry') or 'Industry not set'}",
                severity="low",
                organization_name=row["organization_name"],
                occurred_at=row.get("occurred_at"),
                action_label="Open client",
                href="/dashboard/clients",
            )
        )

    return KpiDetailOut(
        key="active_clients",
        label="Active clients",
        summary=f"{total_orgs} active organizations on the platform",
        total=total_orgs,
        recommended_actions=[
            KpiRecommendedActionOut(
                label="Review client health weekly",
                description="Use Client Health to spot declining engagement before churn.",
            ),
            KpiRecommendedActionOut(
                label="Prioritize at-risk accounts",
                description="Reach out to clients with no logins or low completion rates.",
            ),
        ],
        items=items,
    )


async def _at_risk_clients_detail(db: AsyncSession) -> KpiDetailOut:
    engagement_rows, _ = await engagement_repository.fetch_org_engagement_rows(
        db, page=1, limit=500
    )
    org_items = [engagement_metrics.build_org_engagement(row) for row in engagement_rows]
    at_risk_items = [org for org in org_items if org.risk_level in ("at_risk", "critical", "watch")]
    at_risk_items.sort(key=lambda item: (item.health_score, item.organization_name))

    items: List[KpiDetailItemOut] = []
    for org in at_risk_items[:25]:
        primary_signal = org.at_risk_signals[0] if org.at_risk_signals else None
        description = (
            primary_signal.message
            if primary_signal
            else f"Health score {org.health_score} · {org.activity.wau} WAU"
        )
        items.append(
            KpiDetailItemOut(
                id=f"org:{org.organization_id}",
                category="client",
                title=org.organization_name,
                description=description,
                severity=_severity_from_risk(org.risk_level),
                organization_name=org.organization_name,
                action_label="View health",
                href="/dashboard/engagement",
            )
        )

    return KpiDetailOut(
        key="at_risk_clients",
        label="At-risk clients",
        summary=f"{len(at_risk_items)} clients flagged by engagement signals",
        total=len(at_risk_items),
        recommended_actions=[
            KpiRecommendedActionOut(
                label="Schedule customer outreach",
                description="Contact admins at accounts with no recent logins or stalled onboarding.",
            ),
            KpiRecommendedActionOut(
                label="Review learning completion",
                description="Clients below 20% completion may need content or enablement support.",
            ),
            KpiRecommendedActionOut(
                label="Check adoption gaps",
                description="Verify integrations, coaching, and library usage for under-adopted accounts.",
            ),
        ],
        items=items,
    )


async def _open_incidents_detail(db: AsyncSession) -> KpiDetailOut:
    items: List[KpiDetailItemOut] = []

    ticket_rows, _ = await support_repository.list_tickets(db, page=1, limit=30)
    for row in ticket_rows:
        ticket = support_metrics.build_ticket(row)
        if ticket.status in RESOLVED_STATUSES:
            continue
        items.append(
            KpiDetailItemOut(
                id=f"ticket:{ticket.ticket_id}",
                category="support",
                title=ticket.subject,
                description=ticket.description[:200] if ticket.description else ticket.channel,
                severity=_severity_from_priority(ticket.priority),
                organization_name=ticket.organization_name,
                occurred_at=ticket.created_at,
                action_label="Open ticket",
                href="/dashboard/support",
            )
        )

    job_rows, _ = await generation_repository.list_jobs(db, page=1, limit=20, inbox_only=True)
    for row in job_rows:
        job_id = row["id"]
        org_name = row.get("organization_name") or "Unknown org"
        status = row.get("status") or "unknown"
        is_stalled = bool(row.get("is_stalled"))
        error = row.get("error") or ("Job stalled — no progress" if is_stalled else "Job failed")
        items.append(
            KpiDetailItemOut(
                id=f"job:{job_id}",
                category="job",
                title=f"{org_name} · {row.get('source', 'job')} ({status})",
                description=error[:200],
                severity="high" if status == "failed" else "medium",
                organization_name=org_name,
                occurred_at=row.get("created_at"),
                action_label="View jobs",
                href="/dashboard/generation",
            )
        )

    for row in await repository.fetch_integration_errors(db, limit=10):
        items.append(
            KpiDetailItemOut(
                id=f"integration:{row['id']}",
                category="integration",
                title=f"{row['organization_name']} · {row['provider']} sync error",
                description=(row.get("error_message") or "Integration sync failed")[:200],
                severity="high",
                organization_name=row.get("organization_name"),
                occurred_at=row.get("occurred_at"),
                action_label="View reliability",
                href="/dashboard/reliability",
            )
        )

    items.sort(
        key=lambda item: (
            {"urgent": 0, "high": 1, "medium": 2, "low": 3}.get(item.severity, 4),
            -(item.occurred_at.timestamp() if item.occurred_at else 0),
        ),
    )

    return KpiDetailOut(
        key="open_incidents",
        label="Open incidents",
        summary=f"{len(items)} items need ops attention across support, jobs, and integrations",
        total=len(items),
        recommended_actions=[
            KpiRecommendedActionOut(
                label="Triage support inbox first",
                description="Assign owners and respond to open tickets — especially SLA-breached items.",
            ),
            KpiRecommendedActionOut(
                label="Retry or cancel stalled jobs",
                description="Failed or stuck generation jobs block client content delivery.",
            ),
            KpiRecommendedActionOut(
                label="Fix integration sync errors",
                description="CRM sync failures prevent pipeline data from reaching client workspaces.",
            ),
        ],
        items=items,
    )


async def _platform_wau_detail(db: AsyncSession) -> KpiDetailOut:
    engagement_rows, _ = await engagement_repository.fetch_org_engagement_rows(
        db, page=1, limit=500
    )
    org_items = [engagement_metrics.build_org_engagement(row) for row in engagement_rows]

    usage_rows = await metering_repository.fetch_usage_rows(db, days=30)
    org_map = metering_metrics.aggregate_usage_rows(usage_rows)

    items: List[KpiDetailItemOut] = []

    inactive = [org for org in org_items if org.activity.wau == 0 and org.activity.team_size > 0]
    inactive.sort(key=lambda org: org.organization_name)
    for org in inactive[:10]:
        items.append(
            KpiDetailItemOut(
                id=f"inactive:{org.organization_id}",
                category="usage",
                title=f"{org.organization_name} · no weekly activity",
                description=f"{org.activity.team_size} seats · 0 users active in the last 7 days",
                severity="medium",
                organization_name=org.organization_name,
                action_label="View health",
                href="/dashboard/engagement",
            )
        )

    top_active = sorted(org_items, key=lambda org: org.activity.wau, reverse=True)[:8]
    for org in top_active:
        if org.activity.wau == 0:
            continue
        items.append(
            KpiDetailItemOut(
                id=f"wau:{org.organization_id}",
                category="usage",
                title=f"{org.organization_name} · {org.activity.wau} WAU",
                description=f"DAU {org.activity.dau} · MAU {org.activity.mau} · {org.activity.active_rate_pct}% active rate",
                severity="low",
                organization_name=org.organization_name,
                action_label="View health",
                href="/dashboard/engagement",
            )
        )

    spenders = sorted(
        org_map.items(),
        key=lambda entry: entry[1].get("mtd_cost_cents") or 0,
        reverse=True,
    )[:5]
    for org_id, bucket in spenders:
        mtd_cents = bucket.get("mtd_cost_cents") or 0
        if mtd_cents <= 0:
            continue
        meta = bucket.get("meta") or {}
        org_name = meta.get("organization_name") or "Client"
        items.append(
            KpiDetailItemOut(
                id=f"spend:{org_id}",
                category="billing",
                title=f"{org_name} · ${mtd_cents / 100:.2f} MTD",
                description=f"{bucket.get('total_events') or 0} API events this month",
                severity="low",
                organization_name=org_name,
                action_label="View API costs",
                href="/dashboard/metering",
            )
        )

    metering = await get_metering_overview(db)
    platform_wau = sum(org.activity.wau for org in org_items)

    return KpiDetailOut(
        key="platform_wau",
        label="Platform WAU",
        summary=f"{platform_wau} weekly active users · ${metering.mtd_cost_usd:,.2f} API spend MTD",
        total=platform_wau,
        recommended_actions=[
            KpiRecommendedActionOut(
                label="Re-engage inactive accounts",
                description="Clients with seats but zero WAU are at higher churn risk.",
            ),
            KpiRecommendedActionOut(
                label="Monitor API spend outliers",
                description="Review high-usage clients for quota warnings and cost anomalies.",
            ),
        ],
        items=items,
    )
