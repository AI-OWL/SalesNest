"""Aggregate AWS + Supabase + LLM infra cost for platform ops."""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
from typing import Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.infra_cost import (
    CostLineItem,
    CostSeriesPoint,
    InfraCostOverviewOut,
    InfraKpiDetailOut,
    InfraKpiOut,
)
from app.features.platform_ops.services.infra_cost import aws as aws_mod
from app.features.platform_ops.services.infra_cost import forecast, llm_spend, supabase_est

_VALID_KEYS = {"total_mtd", "aws", "llm_api", "supabase", "projected_eom"}


def _share(amount: float, total: float) -> float:
    if total <= 0:
        return 0.0
    return round((amount / total) * 100, 1)


def _merge_daily(*series_lists: List[dict]) -> List[CostSeriesPoint]:
    bucket: Dict[str, float] = {}
    for series in series_lists:
        for point in series:
            day = str(point.get("date") or "")[:10]
            if not day:
                continue
            bucket[day] = bucket.get(day, 0.0) + float(point.get("amount_usd") or 0)
    return [
        CostSeriesPoint(date=day, amount_usd=round(amount, 4))
        for day, amount in sorted(bucket.items())
    ]


def _line_items(
    *,
    category: str,
    rows: List[dict],
    total: float,
    source: str,
) -> List[CostLineItem]:
    items: List[CostLineItem] = []
    for idx, row in enumerate(rows):
        amount = float(row.get("amount_usd") or 0)
        items.append(
            CostLineItem(
                id=f"{category}-{idx}",
                category=category,
                service=str(row.get("service") or "Unknown"),
                amount_usd=round(amount, 4),
                share_pct=_share(amount, total),
                source=source,  # type: ignore[arg-type]
                hint=row.get("hint"),
            )
        )
    return items


# Cache — Cost Explorer + optional LLM narrative are expensive.
_OVERVIEW_CACHE_TTL_SEC = 90.0
_FAST_CACHE_TTL_SEC = 60.0
_overview_cache: tuple[float, InfraCostOverviewOut, dict] | None = None
_fast_overview_cache: tuple[float, InfraCostOverviewOut] | None = None


async def _build_overview_bundle(
    db: AsyncSession,
    *,
    skip_aws_ce: bool = False,
    skip_llm_narrative: bool = False,
) -> tuple[InfraCostOverviewOut, dict]:
    llm = await llm_spend.fetch_llm_api_cost(db)
    supabase = await supabase_est.fetch_supabase_cost(db)
    misc = supabase_est.fetch_misc_saas_cost()

    if skip_aws_ce:
        aws = aws_mod.estimate_aws_from_signals(llm_mtd_usd=float(llm["mtd_usd"]))
        aws["message"] = (aws.get("message") or "") + " · fast path (CE skipped)"
    else:
        # Cost Explorer is sync boto3 — never block the event loop.
        aws_live = await asyncio.to_thread(aws_mod.fetch_aws_costs_mtd)
        if aws_live.get("status") == "live":
            aws = aws_live
        else:
            aws = aws_mod.estimate_aws_from_signals(llm_mtd_usd=float(llm["mtd_usd"]))
            aws["message"] = aws_live.get("message") or aws.get("message")

    aws_mtd = float(aws["mtd_usd"])
    llm_mtd = float(llm["mtd_usd"])
    supabase_mtd = float(supabase["mtd_usd"])
    misc_mtd = float(misc["mtd_usd"])
    total_mtd = round(aws_mtd + llm_mtd + supabase_mtd + misc_mtd, 2)

    proj = forecast.project_month_end(total_mtd)
    projected = float(proj["projected_eom_usd"])

    by_category = [
        CostLineItem(
            id="cat-aws",
            category="AWS",
            service="SalesNest AWS services",
            amount_usd=aws_mtd,
            share_pct=_share(aws_mtd, total_mtd),
            source=aws["status"],
            hint=aws.get("message"),
        ),
        CostLineItem(
            id="cat-llm",
            category="LLM / API",
            service="OpenAI / product AI workflows",
            amount_usd=llm_mtd,
            share_pct=_share(llm_mtd, total_mtd),
            source=llm["status"],
            hint=llm.get("message"),
        ),
        CostLineItem(
            id="cat-supabase",
            category="Supabase",
            service="Postgres + Auth + Storage",
            amount_usd=supabase_mtd,
            share_pct=_share(supabase_mtd, total_mtd),
            source=supabase["status"],
            hint=supabase.get("message"),
        ),
        CostLineItem(
            id="cat-misc",
            category="Other SaaS",
            service="Resend / Redis / misc",
            amount_usd=misc_mtd,
            share_pct=_share(misc_mtd, total_mtd),
            source=misc["status"],
            hint=misc.get("message"),
        ),
    ]

    daily_total = _merge_daily(
        aws.get("daily") or [],
        llm.get("daily") or [],
        supabase.get("daily") or [],
    )

    top_aws = [r["service"] for r in (aws.get("by_service") or [])[:3]]
    top_llm = [r["service"] for r in (llm.get("by_service") or [])[:3]]

    base_narrative = forecast.rule_based_narrative(
        total_mtd=total_mtd,
        aws_mtd=aws_mtd,
        llm_mtd=llm_mtd,
        supabase_mtd=supabase_mtd,
        projected_eom=projected,
        aws_status=str(aws["status"]),
        top_aws=top_aws,
        top_llm=top_llm,
    )
    llm_narrative = None
    if not skip_llm_narrative:
        llm_narrative = await forecast.maybe_llm_narrative(
            f"{base_narrative}\nAWS services: {top_aws}\nLLM workflows: {top_llm}\n"
            f"Projection inputs: {proj}"
        )
    narrative = llm_narrative or base_narrative

    pace_vs_calendar = projected - total_mtd
    kpis = [
        InfraKpiOut(
            key="total_mtd",
            label="Total MTD",
            value=f"${total_mtd:,.2f}",
            hint="AWS + LLM + Supabase + misc",
            amount_usd=total_mtd,
            trend_direction="up" if total_mtd > 0 else "flat",
            source="live" if aws["status"] == "live" and llm["status"] == "live" else "estimated",
        ),
        InfraKpiOut(
            key="aws",
            label="AWS",
            value=f"${aws_mtd:,.2f}",
            hint=(
                "SalesNest ASGs (live)"
                if aws["status"] == "live"
                else "Estimated (no CE credentials)"
            ),
            amount_usd=aws_mtd,
            source=aws["status"],
            alert=aws["status"] != "live",
        ),
        InfraKpiOut(
            key="llm_api",
            label="LLM / API",
            value=f"${llm_mtd:,.2f}",
            hint=f"{llm.get('tokens', 0):,} tokens metered",
            amount_usd=llm_mtd,
            source=llm["status"],
        ),
        InfraKpiOut(
            key="supabase",
            label="Supabase",
            value=f"${supabase_mtd:,.2f}",
            hint="Prorated plan estimate",
            amount_usd=supabase_mtd,
            source=supabase["status"],
        ),
        InfraKpiOut(
            key="projected_eom",
            label="Projected EOM",
            value=f"${projected:,.2f}",
            hint=f"~${proj['avg_daily_usd']:.2f}/day · {proj['remaining_days']} days left",
            amount_usd=projected,
            trend_direction="up" if pace_vs_calendar > 0 else "flat",
            source="estimated",
            alert=projected > total_mtd * 1.4 and proj["day_of_month"] >= 7,
        ),
    ]

    assumptions = [
        "LLM costs use in-product metering rates (cents per 1K tokens by workflow).",
        "AWS is scoped to SalesNest Auto Scaling groups (name prefix AWS_COST_ASG_PREFIX, default salesnest) — not the full shared account bill.",
        "Supabase billing is not exposed via API — MTD is prorated from SUPABASE_PLAN_MONTHLY_USD.",
        "Projected EOM = (MTD / day_of_month) × days_in_month.",
        misc.get("message") or "Misc SaaS from INFRA_MISC_MONTHLY_USD.",
    ]

    overview = InfraCostOverviewOut(
        kpis=kpis,
        daily_total=daily_total,
        by_category=by_category,
        aws_status=aws["status"],
        supabase_status=supabase["status"],
        llm_status=llm["status"],
        forecast_narrative=narrative,
        assumptions=assumptions,
        generated_at=datetime.now(timezone.utc),
    )
    bundle = {"aws": aws, "llm": llm, "supabase": supabase, "misc": misc, "proj": proj}
    return overview, bundle


async def get_overview(db: AsyncSession, *, fast: bool = False) -> InfraCostOverviewOut:
    """
    Infra cost overview.

    fast=True skips AWS Cost Explorer + LLM narrative (seconds → ms). Used by
    Command Center so the home dashboard is not blocked by CE / OpenAI.
    """
    global _overview_cache, _fast_overview_cache

    now = time.monotonic()
    if fast:
        if _fast_overview_cache and (now - _fast_overview_cache[0]) < _FAST_CACHE_TTL_SEC:
            return _fast_overview_cache[1]
        # Prefer a warm full cache if present — still accurate enough for CC.
        if _overview_cache and (now - _overview_cache[0]) < _OVERVIEW_CACHE_TTL_SEC:
            return _overview_cache[1]
        overview, _bundle = await _build_overview_bundle(
            db, skip_aws_ce=True, skip_llm_narrative=True
        )
        _fast_overview_cache = (now, overview)
        return overview

    if _overview_cache and (now - _overview_cache[0]) < _OVERVIEW_CACHE_TTL_SEC:
        return _overview_cache[1]
    overview, bundle = await _build_overview_bundle(db)
    _overview_cache = (now, overview, bundle)
    _fast_overview_cache = (now, overview)
    return overview


async def get_kpi_detail(db: AsyncSession, key: str) -> Optional[InfraKpiDetailOut]:
    if key not in _VALID_KEYS:
        return None

    global _overview_cache

    now = time.monotonic()
    if _overview_cache and (now - _overview_cache[0]) < _OVERVIEW_CACHE_TTL_SEC:
        overview, bundle = _overview_cache[1], _overview_cache[2]
    else:
        overview, bundle = await _build_overview_bundle(db)
        _overview_cache = (now, overview, bundle)

    kpi = next((k for k in overview.kpis if k.key == key), None)
    if not kpi:
        return None

    aws = bundle["aws"]
    llm = bundle["llm"]
    supabase = bundle["supabase"]

    if key == "aws":
        items = _line_items(
            category="AWS",
            rows=aws.get("by_service") or [],
            total=float(aws["mtd_usd"]),
            source=aws["status"],
        )
        series = [
            CostSeriesPoint(date=p["date"], amount_usd=float(p["amount_usd"]))
            for p in aws.get("daily") or []
        ]
        return InfraKpiDetailOut(
            key="aws",
            title="SalesNest AWS services",
            subtitle=aws.get("message") or "SalesNest Auto Scaling groups",
            why="Compute for SalesNest backend, frontend, voice-agent, kokoro-tts, and course-video workers only — shared-account spend is excluded.",
            amount_usd=float(aws["mtd_usd"]),
            source=aws["status"],
            stats=[
                {"label": "MTD", "value": f"${float(aws['mtd_usd']):,.2f}"},
                {"label": "Services", "value": str(len(items))},
                {"label": "ASGs", "value": str(aws.get("asg_count") or len(items))},
            ],
            series=series,
            line_items=items,
            assumptions=[aws.get("message") or ""],
            narrative=overview.forecast_narrative,
        )

    if key == "llm_api":
        items = _line_items(
            category="LLM",
            rows=llm.get("by_service") or [],
            total=float(llm["mtd_usd"]),
            source=llm["status"],
        )
        series = [
            CostSeriesPoint(date=p["date"], amount_usd=float(p["amount_usd"]))
            for p in llm.get("daily") or []
        ]
        return InfraKpiDetailOut(
            key="llm_api",
            title="LLM & product API spend",
            subtitle=llm.get("message") or "Metered AI workflows",
            why="Token-based cost of DNA enrichment, module generation, coaching, research, and related AI paths.",
            amount_usd=float(llm["mtd_usd"]),
            source=llm["status"],
            stats=[
                {"label": "MTD", "value": f"${float(llm['mtd_usd']):,.2f}"},
                {"label": "Tokens", "value": f"{int(llm.get('tokens') or 0):,}"},
                {"label": "Events", "value": f"{int(llm.get('events') or 0):,}"},
            ],
            series=series,
            line_items=items,
            assumptions=[llm.get("message") or ""],
            narrative=overview.forecast_narrative,
        )

    if key == "supabase":
        items = _line_items(
            category="Supabase",
            rows=supabase.get("by_service") or [],
            total=float(supabase["mtd_usd"]),
            source=supabase["status"],
        )
        series = [
            CostSeriesPoint(date=p["date"], amount_usd=float(p["amount_usd"]))
            for p in supabase.get("daily") or []
        ]
        signals = supabase.get("signals") or {}
        return InfraKpiDetailOut(
            key="supabase",
            title="Supabase platform",
            subtitle=supabase.get("message") or "Managed Postgres",
            why="Primary datastore (Auth, Postgres, Storage). Billing is plan-based; we prorate the configured monthly plan.",
            amount_usd=float(supabase["mtd_usd"]),
            source=supabase["status"],
            stats=[
                {"label": "MTD", "value": f"${float(supabase['mtd_usd']):,.2f}"},
                {"label": "Plan / mo", "value": f"${float(supabase.get('monthly_usd') or 0):,.2f}"},
                {"label": "Orgs", "value": str(signals.get("organizations", "—"))},
            ],
            series=series,
            line_items=items,
            assumptions=overview.assumptions,
            narrative=overview.forecast_narrative,
        )

    if key == "projected_eom":
        total = next(k.amount_usd for k in overview.kpis if k.key == "total_mtd")
        proj_full = forecast.project_month_end(total)
        return InfraKpiDetailOut(
            key="projected_eom",
            title="Month-end projection",
            subtitle="Linear run-rate from MTD spend",
            why="Assumes remaining days continue at the average daily spend so far this month.",
            amount_usd=float(proj_full["projected_eom_usd"]),
            source="estimated",
            stats=[
                {
                    "label": "Projected EOM",
                    "value": f"${float(proj_full['projected_eom_usd']):,.2f}",
                },
                {"label": "Avg / day", "value": f"${float(proj_full['avg_daily_usd']):,.2f}"},
                {"label": "Days left", "value": str(proj_full["remaining_days"])},
            ],
            series=overview.daily_total,
            line_items=overview.by_category,
            assumptions=overview.assumptions,
            narrative=overview.forecast_narrative,
        )

    return InfraKpiDetailOut(
        key="total_mtd",
        title="Total infrastructure MTD",
        subtitle="Combined cloud + AI + data platform",
        why="Roll-up of AWS, LLM/API metering, Supabase plan, and miscellaneous SaaS.",
        amount_usd=kpi.amount_usd,
        source=kpi.source,
        stats=[
            {"label": "Total MTD", "value": kpi.value},
            {
                "label": "Projected EOM",
                "value": next(k.value for k in overview.kpis if k.key == "projected_eom"),
            },
            {"label": "Categories", "value": str(len(overview.by_category))},
        ],
        series=overview.daily_total,
        line_items=list(overview.by_category),
        assumptions=overview.assumptions,
        narrative=overview.forecast_narrative,
    )
