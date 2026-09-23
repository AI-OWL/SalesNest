"""Month-end projection + optional LLM narrative for infra cost."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

from app.features.platform_ops.logging_bridge import get_logger
from app.features.platform_ops.settings_bridge import get_settings

logger = get_logger(__name__)


def project_month_end(mtd_usd: float, *, today: Optional[date] = None) -> Dict[str, Any]:
    d = today or datetime.now(timezone.utc).date()
    start = d.replace(day=1)
    if d.month == 12:
        next_month = date(d.year + 1, 1, 1)
    else:
        next_month = date(d.year, d.month + 1, 1)
    days_in_month = (next_month - start).days
    day_of_month = (d - start).days + 1
    avg_daily = mtd_usd / max(day_of_month, 1)
    projected = round(avg_daily * days_in_month, 2)
    remaining_days = max(days_in_month - day_of_month, 0)
    return {
        "projected_eom_usd": projected,
        "avg_daily_usd": round(avg_daily, 4),
        "day_of_month": day_of_month,
        "days_in_month": days_in_month,
        "remaining_days": remaining_days,
        "pace_pct": round((day_of_month / max(days_in_month, 1)) * 100, 1),
    }


def rule_based_narrative(
    *,
    total_mtd: float,
    aws_mtd: float,
    llm_mtd: float,
    supabase_mtd: float,
    projected_eom: float,
    aws_status: str,
    top_aws: List[str],
    top_llm: List[str],
) -> str:
    parts = [
        f"Month-to-date infrastructure + AI spend is ${total_mtd:,.2f}, "
        f"on pace for about ${projected_eom:,.2f} by month end.",
        f"Breakdown: AWS ${aws_mtd:,.2f} ({aws_status}), "
        f"LLM/API ${llm_mtd:,.2f}, Supabase ${supabase_mtd:,.2f}.",
    ]
    if top_llm:
        parts.append(f"Highest LLM workflows: {', '.join(top_llm[:3])}.")
    if top_aws:
        parts.append(f"Top AWS services: {', '.join(top_aws[:3])}.")
    if llm_mtd > aws_mtd * 1.5:
        parts.append(
            "LLM usage is the primary cost driver — watch generation and enrichment volume."
        )
    elif aws_mtd > llm_mtd * 1.5:
        parts.append("AWS infrastructure dominates this period — review compute and data transfer.")
    else:
        parts.append("Spend is relatively balanced between cloud infra and model usage.")
    return " ".join(parts)


async def maybe_llm_narrative(prompt_context: str) -> Optional[str]:
    settings = get_settings()
    if not settings.openai_api_key:
        return None
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.openai_model or "gpt-4o-mini",
                    "temperature": 0.3,
                    "max_tokens": 220,
                    "messages": [
                        {
                            "role": "system",
                            "content": (
                                "You are a FinOps analyst for SalesNest. "
                                "Write 3 short sentences: (1) MTD vs run-rate, "
                                "(2) top cost drivers, (3) one actionable recommendation. "
                                "No markdown. Be concrete with dollar figures from the context."
                            ),
                        },
                        {"role": "user", "content": prompt_context},
                    ],
                },
            )
        if resp.status_code >= 400:
            logger.warning("infra_forecast_llm_failed", status=resp.status_code)
            return None
        data = resp.json()
        content = data.get("choices", [{}])[0].get("message", {}).get("content", "").strip()
        return content or None
    except Exception as exc:
        logger.warning("infra_forecast_llm_error", error=str(exc))
        return None
