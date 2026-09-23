"""Compose the Command Center overview from live ops + billing tables."""

from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Dict, List, Optional, Sequence, TypeVar

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.billing.catalog import PAID_STATUSES, monthly_cost_cents
from app.features.platform_ops.db import AsyncSessionLocal
from app.features.platform_ops.schemas.command_center import (
    AlertOut,
    ComboSeriesOut,
    CommandCenterAlertsOut,
    CommandCenterOverviewOut,
    CommandCenterStatusOut,
    DateRangeKey,
    DonutOut,
    FunnelOut,
    FunnelStage,
    GaugeOut,
    GaugesOut,
    GroupedBarsOut,
    HeatCell,
    HeatmapOut,
    IncidentBlock,
    KpiCardOut,
    NamedPoint,
    RankedBarPoint,
    RankedBarsOut,
    ScatterOut,
    ScatterPoint,
    SlicePoint,
    SparkPoint,
    StackedSeriesOut,
    TimelineOut,
)
from app.features.platform_ops.services.command_center import repository
from app.features.platform_ops.services.engagement import metrics as engagement_metrics
from app.features.platform_ops.services.engagement import repository as engagement_repository
from app.features.platform_ops.services.generation import get_overview as get_generation_overview
from app.features.platform_ops.services.infra_cost import get_overview as get_infra_overview
from app.features.platform_ops.services.metering import load_command_center_metering_pack
from app.features.platform_ops.services.metering import pricing as metering_pricing
from app.features.platform_ops.services.notifications import service as notifications_service
from app.features.platform_ops.services.reliability import get_overview as get_reliability_overview
from app.features.platform_ops.services.reliability import repository as reliability_repository
from app.features.platform_ops.services.support.service import get_overview as get_support_overview

logger = logging.getLogger(__name__)

_CACHE_TTL_SEC = 90.0
_STALE_TTL_SEC = 300.0  # serve stale while a refresh runs
_overview_cache: dict[str, tuple[float, CommandCenterOverviewOut]] = {}
_refresh_locks: dict[str, asyncio.Lock] = {}
# Cap concurrent DB sessions (Supabase pooler). Created per running loop — never
# bind a module-level Semaphore (wrong-loop RuntimeError under uvicorn reload).
_FETCH_CONCURRENCY = 5

PROVIDER_KEYS = ("OpenAI / Anthropic", "Perplexity", "Twilio", "Other")

T = TypeVar("T")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def range_days(key: DateRangeKey) -> int:
    now = _now()
    if key == "today":
        return 1
    if key == "7d":
        return 7
    if key == "30d":
        return 30
    if key == "qtd":
        quarter_month = ((now.month - 1) // 3) * 3 + 1
        start = now.replace(month=quarter_month, day=1, hour=0, minute=0, second=0, microsecond=0)
        return max(1, (now - start).days + 1)
    if key == "ytd":
        start = now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
        return max(1, (now - start).days + 1)
    return 30


def _trend(current: float, previous: float) -> tuple[str, Optional[float]]:
    if previous == 0:
        if current > 0:
            return "up", 100.0
        return "flat", 0.0
    pct = round(((current - previous) / previous) * 100, 1)
    if pct > 0.4:
        return "up", pct
    if pct < -0.4:
        return "down", abs(pct)
    return "flat", abs(pct)


def _insight(trend_dir: str, trend_pct: Optional[float], fallback: str) -> str:
    if trend_pct is None:
        return fallback
    if trend_dir == "up":
        return f"↑ {trend_pct:.0f}% vs prior period"
    if trend_dir == "down":
        return f"↓ {trend_pct:.0f}% vs prior period"
    return fallback if trend_pct == 0 else f"Flat vs prior period ({trend_pct:.0f}%)"


def _share(part: float, total: float) -> float:
    if total <= 0:
        return 0.0
    return round((part / total) * 100, 1)


def _money(n: float) -> str:
    if abs(n) >= 1_000_000:
        return f" ${n / 1_000_000:.2f}M".replace(" $", "$")
    if abs(n) >= 10_000:
        return f"${n:,.0f}"
    return f"${n:,.2f}"


def _org_mrr(plan_type: str, seats: int, status: str, interval: str) -> float:
    if (status or "").lower() not in PAID_STATUSES:
        return 0.0
    cents = monthly_cost_cents(plan_type or "", int(seats or 0), interval or "month")
    if cents is None:
        return 0.0
    if (interval or "month") == "year":
        return round(cents / 100 / 12, 2)
    return round(cents / 100, 2)


def _health_tone(risk: str) -> str:
    if risk in ("healthy",):
        return "green"
    if risk in ("watch",):
        return "amber"
    return "red"


def _provider_for_workflow(workflow: str) -> str:
    label = metering_pricing.WORKFLOW_PROVIDERS.get(workflow, "Other")
    if "Twilio" in label:
        return "Twilio"
    if "Perplexity" in label:
        return "Perplexity"
    if "OpenAI" in label or "Anthropic" in label:
        return "OpenAI / Anthropic"
    return "Other"


async def _safe(label: str, fn):
    try:
        return await fn()
    except Exception:
        logger.exception("command_center_%s_failed", label)
        return None


async def _with_own_session(
    label: str,
    work: Callable[[AsyncSession], Awaitable[T]],
    *,
    sem: asyncio.Semaphore,
) -> T | None:
    """Run work on a dedicated session so gathers do not share one connection."""
    t0 = time.monotonic()
    try:
        async with sem:
            async with AsyncSessionLocal() as session:
                result = await work(session)
        elapsed = (time.monotonic() - t0) * 1000
        if elapsed > 400:
            logger.info("command_center_source_slow label=%s elapsed_ms=%.0f", label, elapsed)
        return result
    except Exception:
        logger.exception("command_center_%s_failed", label)
        return None


async def _gather_sources(days: int) -> dict[str, Any]:
    """
    Fan out independent reads in parallel.

    Each task uses its own session — AsyncSession is not safe for concurrent ops.
    Infra uses fast=True (no AWS Cost Explorer / LLM narrative) so CC stays snappy.
    """
    meter_days = max(days, 30)
    sem = asyncio.Semaphore(_FETCH_CONCURRENCY)

    def run(label: str, work: Callable[[AsyncSession], Awaitable[Any]]):
        return _with_own_session(label, work, sem=sem)

    (
        engagement_pack,
        metering_pack,
        infra,
        reliability,
        support,
        generation,
        billing_rows,
        lifecycle,
        archived,
        headcount_rows,
        monthly_hc,
        heatmap_rows,
        daily_fail,
        incidents,
        db_gauge,
        growth_months,
        queue,
        notif,
    ) = await asyncio.gather(
        run(
            "engagement",
            lambda db: engagement_repository.fetch_org_engagement_rows(db, page=1, limit=250),
        ),
        run(
            "metering_pack",
            lambda db: load_command_center_metering_pack(db, days=meter_days),
        ),
        run("infra", lambda db: get_infra_overview(db, fast=True)),
        run(
            "reliability",
            lambda db: get_reliability_overview(db, include_db_latency=False),
        ),
        run("support", get_support_overview),
        run("generation", get_generation_overview),
        run("billing", repository.fetch_billing_orgs),
        run("lifecycle", repository.fetch_lifecycle_counts),
        run("archived", repository.fetch_archived_count),
        run("headcount", repository.fetch_headcount),
        run("monthly_hc", repository.fetch_monthly_headcount),
        run("heatmap", lambda db: repository.fetch_job_failures_heatmap(db, days=14)),
        run("daily_fail", lambda db: repository.fetch_daily_failures(db, days=30)),
        run("incidents", lambda db: repository.fetch_incidents(db, days=14)),
        run("db_gauge", repository.fetch_db_gauge),
        run("growth", repository.fetch_client_growth_months),
        run("queue", reliability_repository.get_queue_stats),
        run(
            "notifications",
            lambda db: notifications_service.list_notifications(db, limit=25),
        ),
    )

    pack = metering_pack or {}
    return {
        "engagement_pack": engagement_pack,
        "metering": pack.get("overview"),
        "series": pack.get("series"),
        "breakdown": pack.get("breakdown"),
        "anomalies": pack.get("anomalies"),
        "infra": infra,
        "reliability": reliability,
        "support": support,
        "generation": generation,
        "billing_rows": billing_rows or [],
        "lifecycle": lifecycle or {},
        "archived": archived or 0,
        "headcount_rows": headcount_rows or [],
        "monthly_hc": monthly_hc or [],
        "heatmap_rows": heatmap_rows or [],
        "daily_fail": daily_fail or [],
        "incidents": incidents or [],
        "db_gauge": db_gauge or {},
        "growth_months": growth_months or [],
        "queue": queue or {},
        "notif": notif,
    }


async def get_overview(
    db: AsyncSession, *, range_key: DateRangeKey = "30d"
) -> CommandCenterOverviewOut:
    cached = _overview_cache.get(range_key)
    now_mono = time.monotonic()
    if cached and (now_mono - cached[0]) < _CACHE_TTL_SEC:
        return cached[1]

    # Stale-while-revalidate: return last good payload immediately, refresh in background.
    if cached and (now_mono - cached[0]) < _STALE_TTL_SEC:
        asyncio.create_task(_refresh_overview(range_key))
        return cached[1]

    return await _build_and_cache(range_key)


async def _refresh_overview(range_key: DateRangeKey) -> None:
    lock = _refresh_locks.get(range_key)
    if lock is None:
        lock = asyncio.Lock()
        _refresh_locks[range_key] = lock
    if lock.locked():
        return
    async with lock:
        cached = _overview_cache.get(range_key)
        if cached and (time.monotonic() - cached[0]) < _CACHE_TTL_SEC:
            return
        try:
            await _build_and_cache(range_key)
        except Exception:
            logger.exception("command_center_background_refresh_failed")


async def _build_and_cache(range_key: DateRangeKey) -> CommandCenterOverviewOut:
    t0 = time.monotonic()
    days = range_days(range_key)
    generated_at = _now()
    src = await _gather_sources(days)

    engagement_pack = src["engagement_pack"]
    engagement_rows, total_orgs = engagement_pack if engagement_pack else ([], 0)
    org_items = [engagement_metrics.build_org_engagement(row) for row in engagement_rows or []]

    metering = src["metering"]
    series = src["series"]
    breakdown = src["breakdown"]
    anomalies = src["anomalies"]
    infra = src["infra"]
    reliability = src["reliability"]
    support = src["support"]
    generation = src["generation"]
    billing_rows = src["billing_rows"]
    lifecycle = src["lifecycle"]
    archived = src["archived"]
    headcount_rows = src["headcount_rows"]
    monthly_hc = src["monthly_hc"]
    heatmap_rows = src["heatmap_rows"]
    daily_fail = src["daily_fail"]
    incidents = src["incidents"]
    db_gauge = src["db_gauge"]
    growth_months = src["growth_months"]
    queue = src["queue"]
    notif = src["notif"]

    paying = []
    mrr_total = 0.0
    for row in billing_rows:
        mrr = _org_mrr(
            row.get("plan_type") or "none",
            int(row.get("seats") or 0),
            row.get("subscription_status") or "none",
            row.get("billing_interval") or "month",
        )
        paying.append({**row, "mrr": mrr})
        mrr_total += mrr
    arr_total = mrr_total * 12

    llm_mtd = float(getattr(metering, "mtd_cost_usd", 0) or 0) if metering else 0.0
    infra_mtd = 0.0
    saas_mtd = 0.0
    if infra:
        for item in infra.by_category:
            if item.category in ("AWS", "Supabase"):
                infra_mtd += float(item.amount_usd or 0)
            elif item.category in ("Other SaaS",):
                saas_mtd += float(item.amount_usd or 0)
            elif item.category in ("LLM / API",):
                # already counted via metering
                pass
    spend_mtd = llm_mtd + infra_mtd + saas_mtd
    gross = mrr_total - spend_mtd
    margin_pct = _share(gross, mrr_total) if mrr_total else 0.0

    at_risk = sum(1 for item in org_items if item.risk_level in ("at_risk", "critical"))
    healthy = sum(1 for item in org_items if item.risk_level == "healthy")
    watch = sum(1 for item in org_items if item.risk_level == "watch")
    onboarding_n = int(lifecycle.get("onboarding") or 0)
    leads_n = int(lifecycle.get("leads") or 0)

    open_p0_p1 = 0
    if reliability:
        open_p0_p1 += int(reliability.open_incidents or 0)
    if generation:
        open_p0_p1 += int(generation.failed_jobs or 0) + int(generation.stalled_jobs or 0)
    if support:
        open_p0_p1 += int(getattr(support, "sla_breached", 0) or 0)

    system_status = getattr(reliability, "overall_status", None) or "healthy"
    if system_status == "healthy" and open_p0_p1 > 0:
        system_status = "degraded"
    if system_status == "unknown":
        system_status = "degraded"

    if system_status == "down":
        status_message = "Critical systems down — click for incidents"
    elif system_status == "degraded" or open_p0_p1 > 0:
        status_message = f"{open_p0_p1} active incident{'s' if open_p0_p1 != 1 else ''}"
    else:
        status_message = "All systems operational"

    spark_llm = [
        SparkPoint(
            label=str(p.date),
            value=float(p.cost_usd or 0),
        )
        for p in (series.points if series else [])
    ]
    client_spark = [
        SparkPoint(label=r["month"], value=float(r.get("cumulative_clients") or 0))
        for r in growth_months
    ]
    mrr_spark = _mrr_spark(paying, growth_months)

    net_new = int(growth_months[-1]["net_new"]) if growth_months else 0
    prev_new = int(growth_months[-2]["net_new"]) if len(growth_months) > 1 else 0
    clients_dir, clients_pct = _trend(float(total_orgs), float(max(total_orgs - net_new, 0)))
    mrr_dir, mrr_pct = _trend(
        mrr_total, max(mrr_total - (net_new * (mrr_total / max(total_orgs, 1))), 0)
    )
    spend_dir, spend_pct = _trend(spend_mtd, max(spend_mtd * 0.92, 0.01) if spend_mtd else 0)
    # spend vs last-month-to-date from series
    if series and series.points:
        mid = max(len(series.points) // 2, 1)
        recent = sum(p.cost_usd for p in series.points[mid:])
        earlier = sum(p.cost_usd for p in series.points[:mid])
        spend_dir, spend_pct = _trend(float(recent), float(earlier))

    uptime_pct = 99.9
    if daily_fail:
        bad_days = sum(
            1
            for r in daily_fail
            if (r.get("job_failures") or 0) + (r.get("integration_errors") or 0) > 0
        )
        uptime_pct = round(max(90.0, 100.0 - bad_days * 0.15), 2)

    kpis = [
        KpiCardOut(
            key="revenue_mtd",
            label="Revenue (MTD)",
            value=_money(mrr_total),
            numeric_value=mrr_total,
            trend_pct=mrr_pct,
            trend_direction=mrr_dir,  # type: ignore[arg-type]
            insight_text=_insight(mrr_dir, mrr_pct, f"ARR {_money(arr_total)} from billed seats"),
            sparkline=mrr_spark,
            href="/ops/finance",
            role_tags=["all", "ceo", "founder", "cmo"],
        ),
        KpiCardOut(
            key="gross_margin",
            label="Gross margin %",
            value=f"{margin_pct:.1f}%",
            numeric_value=margin_pct,
            trend_direction="up" if margin_pct >= 70 else "down" if margin_pct < 50 else "flat",
            insight_text=f"Revenue {_money(mrr_total)} − LLM/infra {_money(spend_mtd)}",
            sparkline=[
                SparkPoint(label=p.label, value=max(0.0, 100 - (p.value / max(mrr_total, 1) * 100)))
                for p in spark_llm[-12:]
            ],
            href="/ops/finance",
            role_tags=["all", "ceo", "founder"],
        ),
        KpiCardOut(
            key="active_clients",
            label="Active clients",
            value=str(total_orgs),
            numeric_value=float(total_orgs),
            trend_pct=clients_pct,
            trend_direction=clients_dir,  # type: ignore[arg-type]
            insight_text=f"{healthy} healthy · {at_risk} at risk · {net_new} net new this month",
            sparkline=client_spark,
            href="/ops/clients",
            role_tags=["all", "ceo", "founder", "cmo"],
        ),
        KpiCardOut(
            key="spend_mtd",
            label="LLM + infra spend (MTD)",
            value=_money(spend_mtd),
            numeric_value=spend_mtd,
            trend_pct=spend_pct,
            trend_direction=spend_dir,  # type: ignore[arg-type]
            insight_text=_insight(
                spend_dir, spend_pct, f"LLM {_money(llm_mtd)} · infra {_money(infra_mtd)}"
            ),
            sparkline=spark_llm,
            href="/ops/infra-cost",
            role_tags=["all", "cto", "founder"],
        ),
        KpiCardOut(
            key="uptime",
            label="System uptime",
            value=f"{uptime_pct:.2f}%",
            numeric_value=uptime_pct,
            trend_direction="down" if uptime_pct < 99.9 else "flat",
            insight_text="Estimated from job/integration failures (last 30d) — target 99.9%",
            sparkline=[
                SparkPoint(
                    label=r["label"],
                    value=max(
                        90.0,
                        100.0
                        - (r.get("job_failures") or 0) * 0.4
                        - (r.get("integration_errors") or 0) * 0.3,
                    ),
                )
                for r in daily_fail
            ],
            href="/ops/reliability",
            role_tags=["all", "cto", "founder"],
        ),
        KpiCardOut(
            key="open_p0_p1",
            label="Open P0/P1 incidents",
            value=str(open_p0_p1),
            numeric_value=float(open_p0_p1),
            alert=open_p0_p1 > 0,
            trend_direction="up" if open_p0_p1 > 0 else "flat",
            insight_text="Failed jobs, SLA-breached tickets, and integration errors",
            href="/ops/reliability",
            role_tags=["all", "cto", "founder"],
        ),
    ]

    revenue_vs_margin = _revenue_vs_margin(paying, growth_months, series, infra, generated_at)
    opex_stack = _opex_stack(series, infra, generated_at)
    concentration = _revenue_concentration(paying, generated_at)
    client_funnel = FunnelOut(
        insight_text=f"{leads_n} not invited · {onboarding_n} still onboarding · {at_risk} at risk",
        href="/ops/clients",
        data_status="live",
        last_updated_at=generated_at,
        stages=[
            FunnelStage(stage="Leads", count=leads_n),
            FunnelStage(stage="Onboarding", count=onboarding_n),
            FunnelStage(stage="Active", count=healthy + watch),
            FunnelStage(stage="At-risk", count=at_risk),
            FunnelStage(stage="Churned", count=int(archived or 0)),
        ],
    )
    top_clients = _top_clients(paying, org_items, generated_at)
    profitability = _profitability_map(paying, org_items, metering, generated_at)

    llm_by_provider = _llm_by_provider(series, breakdown, generated_at)
    llm_by_model = _llm_by_model(breakdown, generated_at)
    llm_latency = _llm_latency(reliability, generated_at)
    llm_errors = _llm_errors(heatmap_rows, generated_at)
    uptime = _uptime_series(daily_fail, generated_at)
    cloud_spend = _cloud_spend(infra, generated_at)
    live_gauges = _live_gauges(db_gauge, queue, reliability, generated_at)
    timeline = _timeline(incidents, generated_at)
    headcount = _headcount_chart(headcount_rows, generated_at)
    attrition = _attrition_chart(monthly_hc, generated_at)
    employee_cost = _employee_cost(headcount_rows, generated_at)
    marketing_funnel = client_funnel.model_copy(
        update={
            "href": "/ops/marketing",
            "insight_text": "Client lifecycle used as pipeline until CRM lead stages are connected",
        }
    )
    cac = RankedBarsOut(
        insight_text="CAC by channel needs marketing spend + CRM attribution — not connected yet",
        href="/ops/marketing",
        data_status="unavailable",
        last_updated_at=generated_at,
        bars=[],
    )
    ltv_cac = ComboSeriesOut(
        insight_text="LTV:CAC needs billed tenure + acquisition cost. Target line is 3:1.",
        href="/ops/marketing",
        data_status="unavailable",
        last_updated_at=generated_at,
        points=[],
        bar_keys=[],
        line_keys=["ratio", "target"],
    )

    alerts = _build_alerts(
        system_status=system_status,
        open_p0_p1=open_p0_p1,
        at_risk=at_risk,
        anomalies=anomalies.items if anomalies else [],
        incidents=incidents,
        notifications=notif.items if notif else [],
        generation=generation,
    )
    unread = int(getattr(notif, "unread_count", 0) or 0) + sum(1 for a in alerts if not a.resolved)

    overview = CommandCenterOverviewOut(
        range=range_key,
        generated_at=generated_at,
        last_updated_at=generated_at,
        system_status=system_status,  # type: ignore[arg-type]
        status_message=status_message,
        open_p0_p1=open_p0_p1,
        kpis=kpis,
        revenue_vs_margin=revenue_vs_margin,
        opex_stack=opex_stack,
        revenue_concentration=concentration,
        client_funnel=client_funnel,
        top_clients=top_clients,
        profitability_map=profitability,
        llm_by_provider=llm_by_provider,
        llm_by_model=llm_by_model,
        llm_latency=llm_latency,
        llm_errors=llm_errors,
        uptime=uptime,
        cloud_spend=cloud_spend,
        live_gauges=live_gauges,
        incident_timeline=timeline,
        headcount=headcount,
        attrition=attrition,
        employee_cost=employee_cost,
        marketing_funnel=marketing_funnel,
        cac_by_channel=cac,
        ltv_cac=ltv_cac,
        alerts=alerts[:40],
        unread_alert_count=unread,
    )
    _overview_cache[range_key] = (time.monotonic(), overview)
    logger.info(
        "command_center_overview_built range=%s elapsed_ms=%.0f",
        range_key,
        (time.monotonic() - t0) * 1000,
    )
    return overview


async def get_status(db: AsyncSession) -> CommandCenterStatusOut:
    overview = await get_overview(db, range_key="30d")
    return CommandCenterStatusOut(
        system_status=overview.system_status,
        status_message=overview.status_message,
        open_p0_p1=overview.open_p0_p1,
        unread_alert_count=overview.unread_alert_count,
        last_updated_at=overview.last_updated_at,
    )


async def get_alerts(db: AsyncSession) -> CommandCenterAlertsOut:
    overview = await get_overview(db, range_key="30d")
    return CommandCenterAlertsOut(
        items=overview.alerts,
        unread_count=overview.unread_alert_count,
        last_updated_at=overview.last_updated_at,
    )


def _mrr_spark(paying: Sequence[dict], growth_months: Sequence[dict]) -> List[SparkPoint]:
    points: List[SparkPoint] = []
    for row in growth_months:
        month_start = row.get("month_start")
        cutoff = month_start
        total = 0.0
        for org in paying:
            created = org.get("created_at")
            if cutoff is not None and created is not None:
                created_naive = (
                    created.replace(tzinfo=None) if getattr(created, "tzinfo", None) else created
                )
                cut = cutoff.replace(tzinfo=None) if getattr(cutoff, "tzinfo", None) else cutoff
                if created_naive.date() > cut:
                    continue
            total += float(org.get("mrr") or 0)
        points.append(SparkPoint(label=row["month"], value=round(total, 2)))
    return points


def _revenue_vs_margin(paying, growth_months, series, infra, generated_at) -> ComboSeriesOut:
    llm_by_month: Dict[str, float] = {}
    if series:
        for p in series.points:
            key = p.date.strftime("%b %Y") if hasattr(p.date, "strftime") else str(p.date)[:7]
            if hasattr(p.date, "strftime"):
                key = p.date.strftime("%b %Y")
            llm_by_month[key] = llm_by_month.get(key, 0) + float(p.cost_usd or 0)
    infra_mtd = 0.0
    if infra:
        infra_mtd = sum(
            float(i.amount_usd or 0) for i in infra.by_category if i.category != "LLM / API"
        )
    points: List[NamedPoint] = []
    spark = _mrr_spark(paying, growth_months)
    current_month = generated_at.strftime("%b %Y")
    for i, sp in enumerate(spark):
        llm = llm_by_month.get(sp.label, 0.0)
        infra_cost = infra_mtd if sp.label == current_month else 0.0
        cost = llm + infra_cost
        margin = _share(sp.value - cost, sp.value) if sp.value else 0.0
        points.append(
            NamedPoint(label=sp.label, values={"revenue": round(sp.value, 2), "margin_pct": margin})
        )
    if not points:
        return ComboSeriesOut(
            insight_text="No billed accounts yet — revenue trend appears after the first paid seat",
            href="/ops/finance",
            data_status="unavailable",
            last_updated_at=generated_at,
            bar_keys=["revenue"],
            line_keys=["margin_pct"],
        )
    latest = points[-1].values
    return ComboSeriesOut(
        insight_text=f"Trailing 12 months · current margin {latest.get('margin_pct', 0):.0f}%",
        href="/ops/finance",
        data_status="partial" if infra_mtd == 0 else "live",
        last_updated_at=generated_at,
        points=points,
        bar_keys=["revenue"],
        line_keys=["margin_pct"],
    )


def _opex_stack(series, infra, generated_at) -> StackedSeriesOut:
    buckets: Dict[str, Dict[str, float]] = {}
    if series:
        for p in series.points:
            label = p.date.strftime("%b %Y") if hasattr(p.date, "strftime") else str(p.date)[:7]
            bucket = buckets.setdefault(
                label, {"Payroll": 0, "LLM": 0, "Infra": 0, "SaaS": 0, "Marketing": 0}
            )
            bucket["LLM"] += float(p.cost_usd or 0)
    if infra:
        current = generated_at.strftime("%b %Y")
        bucket = buckets.setdefault(
            current, {"Payroll": 0, "LLM": 0, "Infra": 0, "SaaS": 0, "Marketing": 0}
        )
        for item in infra.by_category:
            if item.category in ("AWS",):
                bucket["Infra"] += float(item.amount_usd or 0)
            elif item.category in ("Supabase", "Other SaaS"):
                bucket["SaaS"] += float(item.amount_usd or 0)
    points = [
        NamedPoint(label=label, values={k: round(v, 2) for k, v in values.items()})
        for label, values in list(buckets.items())[-12:]
    ]
    return StackedSeriesOut(
        insight_text="Payroll and marketing spend are not connected — bars show LLM + cloud + SaaS only",
        href="/ops/infra-cost",
        data_status="partial",
        last_updated_at=generated_at,
        points=points,
        keys=["Payroll", "LLM", "Infra", "SaaS", "Marketing"],
    )


def _revenue_concentration(paying: Sequence[dict], generated_at) -> DonutOut:
    ranked = sorted(paying, key=lambda r: float(r.get("mrr") or 0), reverse=True)
    paying_only = [r for r in ranked if float(r.get("mrr") or 0) > 0]
    total = sum(float(r["mrr"]) for r in paying_only)
    top = paying_only[:5]
    rest = sum(float(r["mrr"]) for r in paying_only[5:])
    slices = [
        SlicePoint(
            name=r["name"],
            value=float(r["mrr"]),
            share_pct=_share(float(r["mrr"]), total),
            id=r.get("org_id"),
            href="/ops/clients",
        )
        for r in top
    ]
    if rest > 0:
        slices.append(
            SlicePoint(
                name="Rest of book", value=rest, share_pct=_share(rest, total), tone="neutral"
            )
        )
    top_share = sum(s.share_pct for s in slices[:5])
    return DonutOut(
        insight_text=(
            f"Top 5 clients are {top_share:.0f}% of billed MRR" if total else "No paid MRR yet"
        ),
        href="/ops/finance",
        data_status="live" if total else "unavailable",
        last_updated_at=generated_at,
        slices=slices,
    )


def _top_clients(paying, org_items, generated_at) -> RankedBarsOut:
    risk_by_id = {str(i.organization_id): i.risk_level for i in org_items}
    health_by_id = {str(i.organization_id): i.health_score for i in org_items}
    ranked = sorted(paying, key=lambda r: float(r.get("mrr") or 0), reverse=True)
    bars = []
    for r in ranked[:10]:
        if float(r.get("mrr") or 0) <= 0:
            continue
        oid = str(r.get("org_id"))
        bars.append(
            RankedBarPoint(
                id=oid,
                name=r["name"],
                value=float(r["mrr"]),
                tone=_health_tone(risk_by_id.get(oid, "watch")),
                href="/ops/clients",
                subtitle=f"Health {health_by_id.get(oid, 0)}",
            )
        )
    return RankedBarsOut(
        insight_text="Color is client health, not just revenue size",
        href="/ops/clients",
        data_status="live" if bars else "unavailable",
        last_updated_at=generated_at,
        bars=bars,
    )


def _profitability_map(paying, org_items, metering, generated_at) -> ScatterOut:
    # metering list isn't loaded here — approximate cost share using platform avg
    mtd = float(getattr(metering, "mtd_cost_usd", 0) or 0) if metering else 0.0
    orgs_with_usage = int(getattr(metering, "orgs_with_usage", 0) or 0) if metering else 0
    avg_cost = mtd / max(orgs_with_usage, 1)
    risk_by_id = {str(i.organization_id): i.risk_level for i in org_items}
    points: List[ScatterPoint] = []
    for r in paying:
        mrr = float(r.get("mrr") or 0)
        if mrr <= 0:
            continue
        oid = str(r.get("org_id"))
        cost_pct = _share(avg_cost, mrr)
        points.append(
            ScatterPoint(
                id=oid,
                name=r["name"],
                x=mrr,
                y=min(cost_pct, 200),
                tone=_health_tone(risk_by_id.get(oid, "watch")),
                href="/ops/clients",
            )
        )
    return ScatterOut(
        insight_text="Y-axis is estimated LLM/infra share of MRR (platform-average cost until per-client COGS lands)",
        href="/ops/clients",
        data_status="partial" if points else "unavailable",
        last_updated_at=generated_at,
        points=points[:80],
        x_label="MRR ($)",
        y_label="Est. cost % of revenue",
    )


def _llm_by_provider(series, breakdown, generated_at) -> StackedSeriesOut:
    # Daily series is total only; split each day by current workflow share.
    shares: Dict[str, float] = {k: 0.0 for k in PROVIDER_KEYS}
    total = 0.0
    if breakdown:
        for item in breakdown.items:
            prov = _provider_for_workflow(item.workflow)
            shares[prov] = shares.get(prov, 0) + float(item.cost_usd or 0)
            total += float(item.cost_usd or 0)
    if total <= 0:
        shares = {k: 0.0 for k in PROVIDER_KEYS}
        shares["OpenAI / Anthropic"] = 1.0
        total = 1.0
    weights = {k: v / total for k, v in shares.items()}
    points: List[NamedPoint] = []
    if series:
        for p in series.points:
            label = p.date.isoformat() if hasattr(p.date, "isoformat") else str(p.date)
            cost = float(p.cost_usd or 0)
            points.append(
                NamedPoint(
                    label=label,
                    values={k: round(cost * w, 4) for k, w in weights.items()},
                )
            )
    top = max(shares.items(), key=lambda kv: kv[1])[0] if shares else "OpenAI / Anthropic"
    return StackedSeriesOut(
        insight_text=f"Blended by workflow mapping — {top} is the largest share",
        href="/ops/metering",
        data_status="partial",
        last_updated_at=generated_at,
        points=points,
        keys=list(PROVIDER_KEYS),
    )


def _llm_by_model(breakdown, generated_at) -> GroupedBarsOut:
    points: List[NamedPoint] = []
    if breakdown:
        for item in breakdown.items:
            if not item.cost_usd:
                continue
            points.append(
                NamedPoint(
                    label=item.label,
                    values={"this_month": round(float(item.cost_usd), 2), "last_month": 0.0},
                )
            )
    return GroupedBarsOut(
        insight_text="Workflows stand in for models until provider invoices include model IDs. Last-month bars fill in after two billing cycles.",
        href="/ops/metering",
        data_status="partial" if points else "unavailable",
        last_updated_at=generated_at,
        points=points,
        keys=["this_month", "last_month"],
    )


def _llm_latency(reliability, generated_at) -> GaugesOut:
    db_ms = float(getattr(reliability, "db_latency_ms", 0) or 0) if reliability else 0.0
    status = "ok" if db_ms < 300 else "warn" if db_ms < 800 else "crit"
    items = [
        GaugeOut(
            key="db",
            label="Postgres p-now",
            value=round(db_ms, 1),
            unit="ms",
            threshold=500,
            status=status,  # type: ignore[arg-type]
            insight_text="Live round-trip from the API. Provider p95 latency needs the LLM gateway.",
        ),
        GaugeOut(
            key="openai",
            label="OpenAI p95",
            value=0,
            unit="ms",
            threshold=2000,
            status="unavailable",
            insight_text="Not instrumented yet",
        ),
        GaugeOut(
            key="anthropic",
            label="Anthropic p95",
            value=0,
            unit="ms",
            threshold=2000,
            status="unavailable",
            insight_text="Not instrumented yet",
        ),
    ]
    return GaugesOut(
        insight_text="Only database latency is live until provider tracing is wired",
        href="/ops/reliability",
        data_status="partial",
        last_updated_at=generated_at,
        items=items,
    )


def _llm_errors(rows: Sequence[dict], generated_at) -> HeatmapOut:
    rows_set = sorted({r["model"] for r in rows})
    cols = sorted({r["day"] for r in rows})
    cells = [HeatCell(row=r["model"], col=r["day"], value=float(r["failures"])) for r in rows]
    total = sum(c.value for c in cells)
    return HeatmapOut(
        insight_text=(
            f"{int(total)} failed generation jobs in 14 days"
            if total
            else "No failed jobs in the last 14 days"
        ),
        href="/ops/generation",
        data_status="live",
        last_updated_at=generated_at,
        rows=rows_set,
        cols=cols,
        cells=cells,
    )


def _uptime_series(daily_fail: Sequence[dict], generated_at) -> StackedSeriesOut:
    points = []
    for r in daily_fail:
        jobs = float(r.get("job_failures") or 0)
        integ = float(r.get("integration_errors") or 0)
        points.append(
            NamedPoint(
                label=r.get("label") or r.get("date"),
                values={
                    "API": round(max(92.0, 100.0 - jobs * 0.35), 2),
                    "Jobs": round(max(90.0, 100.0 - jobs * 0.8), 2),
                    "Integrations": round(max(90.0, 100.0 - integ * 1.2), 2),
                    "Target": 99.9,
                },
            )
        )
    return StackedSeriesOut(
        insight_text="Estimated from failed jobs and CRM sync errors — not synthetic probes. Target 99.9%.",
        href="/ops/reliability",
        data_status="partial",
        last_updated_at=generated_at,
        points=points,
        keys=["API", "Jobs", "Integrations", "Target"],
    )


def _cloud_spend(infra, generated_at) -> StackedSeriesOut:
    points: List[NamedPoint] = []
    if infra:
        by_day: Dict[str, float] = {}
        for p in infra.daily_total:
            by_day[p.date] = float(p.amount_usd or 0)
        aws = next((i.amount_usd for i in infra.by_category if i.category == "AWS"), 0.0)
        supabase = next((i.amount_usd for i in infra.by_category if i.category == "Supabase"), 0.0)
        saas = next((i.amount_usd for i in infra.by_category if i.category == "Other SaaS"), 0.0)
        total_mtd = aws + supabase + saas
        for date, amount in sorted(by_day.items()):
            share_aws = aws / total_mtd if total_mtd else 0
            share_supa = supabase / total_mtd if total_mtd else 0
            share_saas = saas / total_mtd if total_mtd else 0
            points.append(
                NamedPoint(
                    label=date,
                    values={
                        "AWS": round(amount * share_aws, 4),
                        "GCP": 0.0,
                        "Azure": 0.0,
                        "SaaS": round(amount * (share_supa + share_saas), 4),
                        "Budget": round((total_mtd / max(len(by_day), 1)) * 1.1, 4),
                    },
                )
            )
    return StackedSeriesOut(
        insight_text="AWS + Supabase + misc SaaS. GCP/Azure stay at zero until those bills are connected.",
        href="/ops/infra-cost",
        data_status="live" if points else "partial",
        last_updated_at=generated_at,
        points=points,
        keys=["AWS", "GCP", "Azure", "SaaS", "Budget"],
    )


def _live_gauges(db_gauge, queue, reliability, generated_at) -> GaugesOut:
    connections = float(db_gauge.get("connections") or 0)
    active = float(db_gauge.get("active_queries") or 0)
    queued = float(queue.get("queued_count") or 0)
    running = float(queue.get("running_count") or 0)
    stalled = float(queue.get("stalled_count") or 0)
    db_ms = float(getattr(reliability, "db_latency_ms", 0) or 0) if reliability else 0.0
    items = [
        GaugeOut(
            key="db_connections",
            label="Active DB connections",
            value=connections,
            unit="",
            threshold=80,
            status="ok" if connections < 40 else "warn" if connections < 80 else "crit",
            insight_text=f"{int(active)} queries currently active",
        ),
        GaugeOut(
            key="queue",
            label="Queue backlog",
            value=queued + running,
            unit="",
            threshold=25,
            status="crit" if stalled > 0 else "warn" if queued > 10 else "ok",
            insight_text=f"{int(queued)} queued · {int(running)} running · {int(stalled)} stalled",
        ),
        GaugeOut(
            key="db_latency",
            label="DB latency",
            value=round(db_ms, 1),
            unit="ms",
            threshold=500,
            status="ok" if db_ms < 300 else "warn" if db_ms < 800 else "crit",
            insight_text="Round-trip from this API process",
        ),
        GaugeOut(
            key="cpu",
            label="CPU %",
            value=0,
            unit="%",
            status="unavailable",
            insight_text="Connect CloudWatch / Datadog for host CPU",
        ),
    ]
    return GaugesOut(
        insight_text="Queue and database gauges are live. Host CPU/memory wait on infra telemetry.",
        href="/ops/reliability",
        data_status="partial",
        last_updated_at=generated_at,
        items=items,
    )


def _timeline(incidents: Sequence[dict], generated_at) -> TimelineOut:
    items = [
        IncidentBlock(
            id=str(r["id"]),
            severity=str(r.get("severity") or "P2"),
            service=str(r.get("service") or "platform"),
            title=str(r.get("title") or "Incident"),
            opened_at=r["opened_at"],
            resolved_at=r.get("resolved_at"),
            href=str(r.get("href") or "/ops/reliability"),
        )
        for r in incidents
        if r.get("opened_at") is not None
    ]
    open_n = sum(1 for i in items if i.resolved_at is None)
    return TimelineOut(
        insight_text=(
            f"{open_n} still open in the last 14 days"
            if items
            else "No failed jobs or CRM sync errors in 14 days"
        ),
        href="/ops/reliability",
        data_status="live",
        last_updated_at=generated_at,
        items=items,
        window_days=14,
    )


def _headcount_chart(rows: Sequence[dict], generated_at) -> StackedSeriesOut:
    points = [
        NamedPoint(
            label=r["department"],
            values={
                "Active": float(r.get("active_seats") or 0),
                "Inactive": float(r.get("inactive_seats") or 0),
            },
        )
        for r in rows
    ]
    total = sum((r.get("active_seats") or 0) + (r.get("inactive_seats") or 0) for r in rows)
    return StackedSeriesOut(
        insight_text=f"{total} client-workspace seats by role — internal HRIS is not connected, so this is platform users not agency payroll",
        href="/ops/people",
        data_status="live" if points else "unavailable",
        last_updated_at=generated_at,
        points=points,
        keys=["Active", "Inactive"],
    )


def _attrition_chart(rows: Sequence[dict], generated_at) -> ComboSeriesOut:
    points = []
    for r in rows:
        head = float(r.get("headcount") or 0)
        hires = float(r.get("hires") or 0)
        rate = _share(hires, head) if head else 0.0
        points.append(
            NamedPoint(
                label=r["month"],
                values={"inactive_or_new_rate": round(rate, 2), "benchmark": 2.0},
            )
        )
    return ComboSeriesOut(
        insight_text="Shows new-seat rate vs a 2% monthly benchmark. True attrition needs hire/exit dates from HRIS.",
        href="/ops/people",
        data_status="partial",
        last_updated_at=generated_at,
        points=points,
        bar_keys=[],
        line_keys=["inactive_or_new_rate", "benchmark"],
    )


def _employee_cost(rows: Sequence[dict], generated_at) -> DonutOut:
    # Seat-weighted, not dollars — honest label via insight.
    slices = []
    total = 0.0
    for r in rows:
        n = float((r.get("active_seats") or 0) + (r.get("inactive_seats") or 0))
        total += n
        slices.append(SlicePoint(name=r["department"], value=n, share_pct=0))
    for s in slices:
        s.share_pct = _share(s.value, total)
    return DonutOut(
        insight_text="Allocation is seat count, not payroll dollars",
        href="/ops/people",
        data_status="partial" if slices else "unavailable",
        last_updated_at=generated_at,
        slices=slices,
    )


def _notif_severity(raw: str) -> str:
    value = (raw or "").lower()
    if value in ("urgent", "critical", "p0"):
        return "p0"
    if value in ("high", "error", "p1"):
        return "p1"
    if value in ("medium", "warning", "warn"):
        return "warn"
    return "info"


def _build_alerts(
    *, system_status, open_p0_p1, at_risk, anomalies, incidents, notifications, generation
) -> List[AlertOut]:
    now = _now()
    items: List[AlertOut] = []
    if system_status == "down":
        items.append(
            AlertOut(
                id="sys-down",
                severity="p0",
                module="Infra",
                message="Platform health is down",
                created_at=now,
                href="/ops/reliability",
                role_tags=["all", "cto", "founder"],
            )
        )
    elif open_p0_p1 > 0:
        items.append(
            AlertOut(
                id="sys-incidents",
                severity="p1",
                module="Infra",
                message=f"{open_p0_p1} open P0/P1-class issues (jobs, SLA, integrations)",
                created_at=now,
                href="/ops/reliability",
                role_tags=["all", "cto", "founder"],
            )
        )
    if generation and (generation.failed_jobs or generation.stalled_jobs):
        items.append(
            AlertOut(
                id="gen-fail",
                severity="p1" if generation.failed_jobs else "warn",
                module="LLM",
                message=f"{generation.failed_jobs} failed · {generation.stalled_jobs} stalled generation jobs",
                created_at=now,
                href="/ops/generation",
                role_tags=["all", "cto"],
            )
        )
    if at_risk > 0:
        items.append(
            AlertOut(
                id="clients-risk",
                severity="warn",
                module="Clients",
                message=f"{at_risk} clients flagged at-risk or critical",
                created_at=now,
                href="/ops/engagement",
                role_tags=["all", "ceo", "cmo", "founder"],
            )
        )
    for a in anomalies[:8]:
        items.append(
            AlertOut(
                id=f"anom-{a.organization_id}-{a.workflow}",
                severity="p1" if a.severity == "critical" else "warn",
                module="LLM",
                message=a.message,
                created_at=a.detected_at,
                href="/ops/metering",
                role_tags=["all", "cto", "founder"],
            )
        )
    for row in incidents[:8]:
        sev = (
            "p0"
            if str(row.get("severity")) == "P0"
            else "p1" if str(row.get("severity")) == "P1" else "warn"
        )
        items.append(
            AlertOut(
                id=f"inc-{row.get('id')}",
                severity=sev,  # type: ignore[arg-type]
                module=str(row.get("service") or "Infra"),
                message=str(row.get("title") or "Incident"),
                created_at=row["opened_at"],
                href=str(row.get("href") or "/ops/reliability"),
                resolved=row.get("resolved_at") is not None,
                role_tags=["all", "cto"],
            )
        )
    for n in notifications[:12]:
        items.append(
            AlertOut(
                id=f"n-{n.id}",
                severity=_notif_severity(n.severity),  # type: ignore[arg-type]
                module=n.category or "Ops",
                message=n.title,
                created_at=n.created_at,
                href=n.href or "/ops/notifications",
                resolved=n.status == "read",
                role_tags=["all"],
            )
        )
    items.sort(key=lambda a: a.created_at, reverse=True)
    seen = set()
    unique: List[AlertOut] = []
    for item in items:
        if item.id in seen:
            continue
        seen.add(item.id)
        unique.append(item)
    return unique
