"""LLM / product API spend from existing metering pipeline."""

from __future__ import annotations

from typing import Any, Dict, List

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.services.metering import get_overview as get_metering_overview
from app.features.platform_ops.services.metering import get_time_series, get_workflow_breakdown


async def fetch_llm_api_cost(db: AsyncSession) -> Dict[str, Any]:
    overview = await get_metering_overview(db, days=30)
    workflows = await get_workflow_breakdown(db)
    series = await get_time_series(db, days=30)

    by_service: List[Dict[str, Any]] = [
        {
            "service": row.label,
            "amount_usd": float(row.cost_usd),
            "workflow": row.workflow,
            "events": row.event_count,
            "tokens": row.token_count,
        }
        for row in workflows.items
        if row.cost_usd > 0
    ]
    by_service.sort(key=lambda r: r["amount_usd"], reverse=True)

    daily = [
        {
            "date": p.date.isoformat() if hasattr(p.date, "isoformat") else str(p.date),
            "amount_usd": float(p.cost_usd),
        }
        for p in series.points
    ]

    return {
        "status": "live",
        "mtd_usd": float(overview.mtd_cost_usd),
        "total_usd_30d": float(overview.total_cost_usd),
        "tokens": int(overview.total_tokens),
        "events": int(overview.total_events),
        "by_service": by_service,
        "daily": daily,
        "message": "Live LLM/API cost from product metering (token × workflow rates).",
    }
