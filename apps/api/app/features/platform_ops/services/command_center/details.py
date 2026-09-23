"""Drill-down payloads for Command Center KPI / widget detail drawers."""

from __future__ import annotations

import logging
from typing import List, Optional, Sequence, Tuple

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.command_center import (
    CommandCenterDetailOut,
    CommandCenterOverviewOut,
    DateRangeKey,
    DetailRowOut,
    DetailSeriesPointOut,
    DetailStatOut,
    KpiCardOut,
)
from app.features.platform_ops.services.assistant.llm import generate_reply
from app.features.platform_ops.services.command_center import service

logger = logging.getLogger(__name__)

_WIDGET_TITLES = {
    "revenue_vs_margin": ("Monthly revenue vs gross margin", "/ops/metering"),
    "opex_stack": ("OpEx composition", "/ops/infra-cost"),
    "revenue_concentration": ("Revenue concentration", "/ops/clients"),
    "client_funnel": ("Client lifecycle", "/ops/clients"),
    "top_clients": ("Top clients by MRR", "/ops/clients"),
    "profitability_map": ("Client profitability map", "/ops/engagement"),
    "llm_by_provider": ("Token cost by provider", "/ops/metering"),
    "llm_by_model": ("Cost per model", "/ops/metering"),
    "llm_latency": ("Provider latency vs SLA", "/ops/reliability"),
    "llm_errors": ("Error heatmap", "/ops/generation"),
    "uptime_series": ("Uptime by service", "/ops/reliability"),
    "cloud_spend": ("Cloud spend vs budget", "/ops/infra-cost"),
    "live_gauges": ("Live operational gauges", "/ops/reliability"),
    "incident_timeline": ("Incident timeline", "/ops/reliability"),
    "headcount": ("Headcount by department", "/ops/overview"),
    "attrition": ("Attrition vs benchmark", "/ops/overview"),
    "employee_cost": ("Employee cost allocation", "/ops/overview"),
    "marketing_funnel": ("Pipeline funnel", "/ops/engagement"),
    "cac_by_channel": ("CAC by channel", "/ops/overview"),
    "ltv_cac": ("LTV:CAC", "/ops/overview"),
}


def _money(n: float) -> str:
    if abs(n) >= 1_000_000:
        return f"${n / 1_000_000:.2f}M"
    if abs(n) >= 10_000:
        return f"${n:,.0f}"
    return f"${n:,.2f}"


def _pct(n: float) -> str:
    return f"{n:.1f}%"


def _linear_forecast(values: Sequence[float], periods: int = 1) -> Optional[float]:
    pts = [float(v) for v in values if v is not None]
    if len(pts) < 2:
        return pts[-1] if pts else None
    n = len(pts)
    xs = list(range(n))
    x_mean = sum(xs) / n
    y_mean = sum(pts) / n
    denom = sum((x - x_mean) ** 2 for x in xs) or 1.0
    slope = sum((x - x_mean) * (y - y_mean) for x, y in zip(xs, pts)) / denom
    intercept = y_mean - slope * x_mean
    return max(0.0, intercept + slope * (n - 1 + periods))


async def get_detail(
    db: AsyncSession,
    *,
    key: str,
    range_key: DateRangeKey = "30d",
    with_llm: bool = True,
) -> CommandCenterDetailOut:
    overview = await service.get_overview(db, range_key=range_key)
    detail = _build_from_overview(overview, key=key, range_key=range_key)
    if with_llm:
        insight, used = await _llm_insight(detail)
        detail.llm_insight = insight
        detail.used_llm = used
    return detail


def _build_from_overview(
    overview: CommandCenterOverviewOut,
    *,
    key: str,
    range_key: DateRangeKey,
) -> CommandCenterDetailOut:
    kpi = next((k for k in overview.kpis if k.key == key), None)
    if kpi:
        return _from_kpi(overview, kpi, range_key)

    builder = {
        "revenue_vs_margin": _from_revenue_vs_margin,
        "opex_stack": _from_opex,
        "revenue_concentration": _from_concentration,
        "client_funnel": _from_client_funnel,
        "top_clients": _from_top_clients,
        "profitability_map": _from_profitability,
        "llm_by_provider": _from_llm_provider,
        "llm_by_model": _from_llm_model,
        "llm_latency": _from_llm_latency,
        "llm_errors": _from_llm_errors,
        "uptime_series": _from_uptime,
        "cloud_spend": _from_cloud,
        "live_gauges": _from_gauges,
        "incident_timeline": _from_incidents,
        "headcount": _from_headcount,
        "attrition": _from_attrition,
        "employee_cost": _from_employee_cost,
        "marketing_funnel": _from_marketing_funnel,
        "cac_by_channel": _from_cac,
        "ltv_cac": _from_ltv_cac,
    }.get(key)

    if not builder:
        raise HTTPException(status_code=404, detail=f"Unknown detail key: {key}")
    return builder(overview, range_key)


def _from_kpi(
    overview: CommandCenterOverviewOut,
    kpi: KpiCardOut,
    range_key: DateRangeKey,
) -> CommandCenterDetailOut:
    series = [DetailSeriesPointOut(label=p.label, value=p.value) for p in kpi.sparkline]
    forecast = _linear_forecast([p.value for p in kpi.sparkline], periods=1)
    forecast_value = None
    forecast_label = None
    forecast_hint = None
    if forecast is not None:
        if "margin" in kpi.key or "uptime" in kpi.key:
            forecast_value = _pct(forecast)
            forecast_label = "Projected next period"
        elif "clients" in kpi.key or "open_p0" in kpi.key:
            forecast_value = f"{forecast:.0f}"
            forecast_label = "Projected next period"
        else:
            forecast_value = _money(forecast)
            forecast_label = "Projected next period"
        forecast_hint = "Linear trend from the sparkline — not a commitment"

    rows: List[DetailRowOut] = []
    if kpi.key == "spend_mtd":
        if overview.llm_by_provider.points:
            last = overview.llm_by_provider.points[-1]
            rows = [
                DetailRowOut(label=k, value=_money(float(last.values.get(k, 0) or 0)))
                for k in overview.llm_by_provider.keys
            ]
        if overview.cloud_spend.points:
            last_c = overview.cloud_spend.points[-1]
            rows.extend(
                DetailRowOut(
                    label=f"Infra · {k}", value=_money(float(last_c.values.get(k, 0) or 0))
                )
                for k in overview.cloud_spend.keys[:4]
            )
    elif kpi.key == "active_clients":
        stages = overview.client_funnel.stages
        total = sum(s.count for s in stages) or 1
        rows = [
            DetailRowOut(
                label=s.stage,
                value=str(s.count),
                share_pct=round(s.count / total * 100, 1),
            )
            for s in stages
        ]
    elif kpi.key == "open_p0_p1":
        rows = [
            DetailRowOut(
                label=f"{item.severity.upper()} · {item.service}",
                value=item.title,
                tone="red" if "0" in item.severity else "amber",
                href=item.href,
            )
            for item in overview.incident_timeline.items[:10]
        ]
    elif kpi.key == "revenue_mtd":
        rows = [
            DetailRowOut(label=b.name, value=_money(b.value), tone=b.tone, href=b.href)
            for b in overview.top_clients.bars[:10]
        ]
    elif kpi.key == "gross_margin":
        if overview.opex_stack.points:
            last = overview.opex_stack.points[-1]
            total = sum(float(v) for v in last.values.values()) or 1
            rows = [
                DetailRowOut(
                    label=k,
                    value=_money(float(last.values.get(k, 0) or 0)),
                    share_pct=round(float(last.values.get(k, 0) or 0) / total * 100, 1),
                )
                for k in overview.opex_stack.keys
            ]

    stats = [
        DetailStatOut(label="Current", value=kpi.value),
        DetailStatOut(
            label="Trend",
            value=(
                f"{kpi.trend_direction} {kpi.trend_pct:.0f}%"
                if kpi.trend_pct is not None
                else kpi.trend_direction
            ),
        ),
        DetailStatOut(label="Range", value=range_key.upper()),
    ]

    return CommandCenterDetailOut(
        key=kpi.key,
        title=kpi.label,
        subtitle=kpi.insight_text,
        primary_value=kpi.value,
        numeric_value=kpi.numeric_value,
        trend_pct=kpi.trend_pct,
        trend_direction=kpi.trend_direction,
        why=kpi.insight_text,
        stats=stats,
        series=series,
        rows=rows,
        forecast_label=forecast_label,
        forecast_value=forecast_value,
        forecast_hint=forecast_hint,
        source_href=kpi.href,
        data_status="live",
        last_updated_at=overview.last_updated_at,
        range=range_key,
    )


def _base_widget(
    overview: CommandCenterOverviewOut,
    key: str,
    range_key: DateRangeKey,
    *,
    why: str,
    primary: str,
    numeric: float,
    series: List[DetailSeriesPointOut],
    rows: List[DetailRowOut],
    data_status: str = "live",
    trend_pct: Optional[float] = None,
) -> CommandCenterDetailOut:
    title, href = _WIDGET_TITLES.get(key, (key.replace("_", " ").title(), "/ops/overview"))
    forecast = _linear_forecast([p.value for p in series], periods=1)
    return CommandCenterDetailOut(
        key=key,
        title=title,
        subtitle=why,
        primary_value=primary,
        numeric_value=numeric,
        trend_pct=trend_pct,
        why=why,
        stats=[
            DetailStatOut(label="Primary", value=primary),
            DetailStatOut(label="Range", value=range_key.upper()),
            DetailStatOut(
                label="Updated", value=overview.last_updated_at.strftime("%b %d · %H:%M")
            ),
        ],
        series=series,
        rows=rows,
        forecast_label="Projected next period" if forecast is not None else None,
        forecast_value=_money(forecast) if forecast is not None else None,
        forecast_hint="Linear trend from recent points" if forecast is not None else None,
        source_href=href,
        data_status=data_status,  # type: ignore[arg-type]
        last_updated_at=overview.last_updated_at,
        range=range_key,
    )


def _series_from_named(points, value_key: Optional[str] = None) -> List[DetailSeriesPointOut]:
    out: List[DetailSeriesPointOut] = []
    for p in points:
        if value_key:
            out.append(
                DetailSeriesPointOut(label=p.label, value=float(p.values.get(value_key, 0) or 0))
            )
        else:
            out.append(
                DetailSeriesPointOut(
                    label=p.label,
                    value=float(sum(float(v) for v in p.values.values())),
                )
            )
    return out


def _from_revenue_vs_margin(overview, range_key):
    chart = overview.revenue_vs_margin
    series = _series_from_named(chart.points, chart.bar_keys[0] if chart.bar_keys else None)
    last = chart.points[-1].values if chart.points else {}
    rev = float(next(iter(last.values()), 0) if last else 0)
    if chart.bar_keys:
        rev = float(last.get(chart.bar_keys[0], rev) or 0)
    rows = [
        DetailRowOut(label=k, value=str(round(float(last.get(k, 0) or 0), 2)))
        for k in list(last.keys())[:8]
    ]
    return _base_widget(
        overview,
        "revenue_vs_margin",
        range_key,
        why=chart.insight_text,
        primary=_money(rev),
        numeric=rev,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_opex(overview, range_key):
    chart = overview.opex_stack
    series = _series_from_named(chart.points)
    last = chart.points[-1].values if chart.points else {}
    total = float(sum(float(v) for v in last.values())) if last else 0.0
    rows = [
        DetailRowOut(
            label=k,
            value=_money(float(last.get(k, 0) or 0)),
            share_pct=round(float(last.get(k, 0) or 0) / total * 100, 1) if total else 0,
        )
        for k in chart.keys
    ]
    return _base_widget(
        overview,
        "opex_stack",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_concentration(overview, range_key):
    chart = overview.revenue_concentration
    rows = [
        DetailRowOut(
            label=s.name,
            value=_money(s.value),
            share_pct=s.share_pct,
            tone=s.tone,
            href=s.href,
        )
        for s in chart.slices
    ]
    total = sum(s.value for s in chart.slices)
    series = [DetailSeriesPointOut(label=s.name, value=s.value) for s in chart.slices]
    return _base_widget(
        overview,
        "revenue_concentration",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_client_funnel(overview, range_key):
    chart = overview.client_funnel
    total = sum(s.count for s in chart.stages) or 1
    rows = [
        DetailRowOut(label=s.stage, value=str(s.count), share_pct=round(s.count / total * 100, 1))
        for s in chart.stages
    ]
    series = [DetailSeriesPointOut(label=s.stage, value=float(s.count)) for s in chart.stages]
    return _base_widget(
        overview,
        "client_funnel",
        range_key,
        why=chart.insight_text,
        primary=str(sum(s.count for s in chart.stages)),
        numeric=float(sum(s.count for s in chart.stages)),
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_top_clients(overview, range_key):
    chart = overview.top_clients
    rows = [
        DetailRowOut(label=b.name, value=_money(b.value), tone=b.tone, href=b.href, share_pct=None)
        for b in chart.bars
    ]
    total = sum(b.value for b in chart.bars)
    series = [DetailSeriesPointOut(label=b.name[:12], value=b.value) for b in chart.bars]
    return _base_widget(
        overview,
        "top_clients",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_profitability(overview, range_key):
    chart = overview.profitability_map
    rows = [
        DetailRowOut(
            label=p.name,
            value=f"MRR {_money(p.x)} · cost {p.y:.0f}%",
            tone=p.tone,
            href=p.href,
        )
        for p in chart.points[:15]
    ]
    series = [DetailSeriesPointOut(label=p.name[:10], value=p.x) for p in chart.points[:12]]
    return _base_widget(
        overview,
        "profitability_map",
        range_key,
        why=chart.insight_text,
        primary=str(len(chart.points)),
        numeric=float(len(chart.points)),
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_llm_provider(overview, range_key):
    chart = overview.llm_by_provider
    series = _series_from_named(chart.points)
    last = chart.points[-1].values if chart.points else {}
    total = float(sum(float(v) for v in last.values())) if last else 0.0
    rows = [
        DetailRowOut(
            label=k,
            value=_money(float(last.get(k, 0) or 0)),
            share_pct=round(float(last.get(k, 0) or 0) / total * 100, 1) if total else 0,
        )
        for k in chart.keys
    ]
    return _base_widget(
        overview,
        "llm_by_provider",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_llm_model(overview, range_key):
    chart = overview.llm_by_model
    rows = []
    series = []
    for p in chart.points:
        val = float(sum(float(v) for v in p.values.values()))
        rows.append(DetailRowOut(label=p.label, value=_money(val)))
        series.append(DetailSeriesPointOut(label=p.label[:14], value=val))
    total = sum(s.value for s in series)
    return _base_widget(
        overview,
        "llm_by_model",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_llm_latency(overview, range_key):
    chart = overview.llm_latency
    rows = [
        DetailRowOut(label=i.label, value=f"{i.value}{i.unit}", tone=i.status) for i in chart.items
    ]
    series = [DetailSeriesPointOut(label=i.label[:12], value=i.value) for i in chart.items]
    primary = f"{chart.items[0].value}{chart.items[0].unit}" if chart.items else "—"
    return _base_widget(
        overview,
        "llm_latency",
        range_key,
        why=chart.insight_text,
        primary=primary,
        numeric=chart.items[0].value if chart.items else 0,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_llm_errors(overview, range_key):
    chart = overview.llm_errors
    rows = [
        DetailRowOut(label=f"{c.row} · {c.col}", value=str(c.value))
        for c in sorted(chart.cells, key=lambda x: -x.value)[:12]
    ]
    series = [DetailSeriesPointOut(label=r.label, value=float(r.value)) for r in rows[:8]]
    total = sum(c.value for c in chart.cells)
    return _base_widget(
        overview,
        "llm_errors",
        range_key,
        why=chart.insight_text,
        primary=str(total),
        numeric=float(total),
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_uptime(overview, range_key):
    chart = overview.uptime
    series = _series_from_named(chart.points)
    last = chart.points[-1].values if chart.points else {}
    rows = [DetailRowOut(label=k, value=f"{float(last.get(k, 0) or 0):.2f}%") for k in chart.keys]
    avg = float(sum(float(v) for v in last.values()) / max(len(last), 1)) if last else 100.0
    return _base_widget(
        overview,
        "uptime_series",
        range_key,
        why=chart.insight_text,
        primary=_pct(avg),
        numeric=avg,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_cloud(overview, range_key):
    chart = overview.cloud_spend
    series = _series_from_named(chart.points)
    last = chart.points[-1].values if chart.points else {}
    total = float(sum(float(v) for v in last.values())) if last else 0.0
    rows = [DetailRowOut(label=k, value=_money(float(last.get(k, 0) or 0))) for k in chart.keys]
    return _base_widget(
        overview,
        "cloud_spend",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_gauges(overview, range_key):
    chart = overview.live_gauges
    rows = [
        DetailRowOut(label=i.label, value=f"{i.value}{i.unit}", tone=i.status) for i in chart.items
    ]
    series = [DetailSeriesPointOut(label=i.label[:12], value=i.value) for i in chart.items]
    return _base_widget(
        overview,
        "live_gauges",
        range_key,
        why=chart.insight_text,
        primary=str(len(chart.items)),
        numeric=float(len(chart.items)),
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_incidents(overview, range_key):
    chart = overview.incident_timeline
    rows = [
        DetailRowOut(
            label=f"{item.severity.upper()} · {item.service}",
            value=item.title,
            tone="red" if "0" in item.severity else "amber",
            href=item.href,
        )
        for item in chart.items
    ]
    return _base_widget(
        overview,
        "incident_timeline",
        range_key,
        why=chart.insight_text,
        primary=str(len(chart.items)),
        numeric=float(len(chart.items)),
        series=[],
        rows=rows,
        data_status=chart.data_status,
    )


def _from_headcount(overview, range_key):
    chart = overview.headcount
    series = _series_from_named(chart.points)
    last = chart.points[-1].values if chart.points else {}
    total = float(sum(float(v) for v in last.values())) if last else 0.0
    rows = [DetailRowOut(label=k, value=str(int(float(last.get(k, 0) or 0)))) for k in chart.keys]
    return _base_widget(
        overview,
        "headcount",
        range_key,
        why=chart.insight_text,
        primary=str(int(total)),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_attrition(overview, range_key):
    chart = overview.attrition
    series = _series_from_named(chart.points, chart.line_keys[0] if chart.line_keys else None)
    last = chart.points[-1].values if chart.points else {}
    rows = [DetailRowOut(label=k, value=str(round(float(last.get(k, 0) or 0), 2))) for k in last]
    primary_n = float(next(iter(last.values()), 0) if last else 0)
    return _base_widget(
        overview,
        "attrition",
        range_key,
        why=chart.insight_text,
        primary=str(round(primary_n, 2)),
        numeric=primary_n,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_employee_cost(overview, range_key):
    chart = overview.employee_cost
    rows = [
        DetailRowOut(label=s.name, value=_money(s.value), share_pct=s.share_pct, tone=s.tone)
        for s in chart.slices
    ]
    total = sum(s.value for s in chart.slices)
    series = [DetailSeriesPointOut(label=s.name, value=s.value) for s in chart.slices]
    return _base_widget(
        overview,
        "employee_cost",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_marketing_funnel(overview, range_key):
    chart = overview.marketing_funnel
    total = sum(s.count for s in chart.stages) or 1
    rows = [
        DetailRowOut(label=s.stage, value=str(s.count), share_pct=round(s.count / total * 100, 1))
        for s in chart.stages
    ]
    series = [DetailSeriesPointOut(label=s.stage, value=float(s.count)) for s in chart.stages]
    return _base_widget(
        overview,
        "marketing_funnel",
        range_key,
        why=chart.insight_text,
        primary=str(sum(s.count for s in chart.stages)),
        numeric=float(sum(s.count for s in chart.stages)),
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_cac(overview, range_key):
    chart = overview.cac_by_channel
    rows = [DetailRowOut(label=b.name, value=_money(b.value), tone=b.tone) for b in chart.bars]
    series = [DetailSeriesPointOut(label=b.name[:12], value=b.value) for b in chart.bars]
    total = sum(b.value for b in chart.bars)
    return _base_widget(
        overview,
        "cac_by_channel",
        range_key,
        why=chart.insight_text,
        primary=_money(total),
        numeric=total,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


def _from_ltv_cac(overview, range_key):
    chart = overview.ltv_cac
    series = _series_from_named(chart.points)
    last = chart.points[-1].values if chart.points else {}
    rows = [DetailRowOut(label=k, value=str(round(float(last.get(k, 0) or 0), 2))) for k in last]
    primary_n = float(next(iter(last.values()), 0) if last else 0)
    return _base_widget(
        overview,
        "ltv_cac",
        range_key,
        why=chart.insight_text,
        primary=str(round(primary_n, 2)),
        numeric=primary_n,
        series=series,
        rows=rows,
        data_status=chart.data_status,
    )


async def _llm_insight(detail: CommandCenterDetailOut) -> Tuple[Optional[str], bool]:
    facts = {
        "metric": detail.title,
        "value": detail.primary_value,
        "numeric": detail.numeric_value,
        "trend_pct": detail.trend_pct,
        "why": detail.why,
        "forecast": detail.forecast_value,
        "stats": [s.model_dump() for s in detail.stats[:6]],
        "top_rows": [r.model_dump() for r in detail.rows[:8]],
        "series_tail": [p.model_dump() for p in detail.series[-8:]],
    }
    prompt = (
        f"Analyze this SalesNest Command Center metric for an internal operator.\n"
        f"Facts (authoritative — do not invent numbers):\n{facts}\n\n"
        f"Write 3 short bullets: (1) what the number means right now, "
        f"(2) near-term forecast / growth or spend risk if the trend continues, "
        f"(3) one concrete next action. Keep under 120 words. No fluff."
    )
    try:
        reply, used = await generate_reply(
            user_message=prompt,
            history=[],
            context={"command_center_detail": facts},
        )
        return reply, used
    except Exception:
        logger.exception("command_center_detail_llm_failed")
        # Deterministic fallback from the same numbers
        bits = [f"{detail.title} is currently {detail.primary_value}."]
        if detail.forecast_value:
            bits.append(
                f"If the recent trend holds, expect about {detail.forecast_value} next period."
            )
        if detail.rows:
            bits.append(f"Largest line item: {detail.rows[0].label} at {detail.rows[0].value}.")
        bits.append("Open the linked ops page for the full audit trail.")
        return " ".join(bits), False
