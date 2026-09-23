"""Supabase + misc SaaS cost estimates for ops console."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.settings_bridge import get_settings


async def fetch_supabase_cost(db: AsyncSession) -> Dict[str, Any]:
    """
    Supabase does not expose customer billing via the project API.
    We prorate the configured plan monthly USD across the month and
    attach light usage signals (org/user counts) for context.
    """
    settings = get_settings()
    monthly = float(settings.supabase_plan_monthly_usd)
    today = datetime.now(timezone.utc).date()
    start = today.replace(day=1)
    days_in_month = (
        date(
            today.year + (1 if today.month == 12 else 0),
            1 if today.month == 12 else today.month + 1,
            1,
        )
        - start
    ).days
    day_of_month = (today - start).days + 1
    mtd = round(monthly * (day_of_month / max(days_in_month, 1)), 2)

    org_count = 0
    user_count = 0
    try:
        result = await db.execute(
            text(
                """
                SELECT
                  (SELECT COUNT(*)::int FROM organizations
                    WHERE (settings->>'archived') IS DISTINCT FROM 'true') AS orgs,
                  (SELECT COUNT(*)::int FROM profiles) AS users
                """
            )
        )
        row = result.mappings().one()
        org_count = int(row["orgs"] or 0)
        user_count = int(row["users"] or 0)
    except Exception:
        pass

    daily: List[Dict[str, Any]] = []
    per_day = monthly / max(days_in_month, 1)
    for i in range(day_of_month):
        d = start + timedelta(days=i)
        daily.append({"date": d.isoformat(), "amount_usd": round(per_day, 4)})

    return {
        "status": "estimated",
        "mtd_usd": mtd,
        "monthly_usd": monthly,
        "daily": daily,
        "by_service": [
            {
                "service": "Supabase Postgres + Auth + Storage (plan)",
                "amount_usd": mtd,
            }
        ],
        "signals": {"organizations": org_count, "profiles": user_count},
        "message": (
            f"Prorated from SUPABASE_PLAN_MONTHLY_USD=${monthly:.2f}/mo "
            f"({org_count} orgs · {user_count} profiles)."
        ),
    }


def fetch_misc_saas_cost() -> Dict[str, Any]:
    settings = get_settings()
    monthly = float(settings.infra_misc_monthly_usd)
    today = datetime.now(timezone.utc).date()
    start = today.replace(day=1)
    if today.month == 12:
        next_month = date(today.year + 1, 1, 1)
    else:
        next_month = date(today.year, today.month + 1, 1)
    days_in_month = (next_month - start).days
    day_of_month = (today - start).days + 1
    mtd = round(monthly * (day_of_month / max(days_in_month, 1)), 2)
    return {
        "status": "estimated",
        "mtd_usd": mtd,
        "monthly_usd": monthly,
        "by_service": [
            {"service": "Resend / Redis / misc SaaS", "amount_usd": mtd},
        ],
        "message": f"Prorated from INFRA_MISC_MONTHLY_USD=${monthly:.2f}/mo.",
    }
