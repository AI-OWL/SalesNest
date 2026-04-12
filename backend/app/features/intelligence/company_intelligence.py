"""
KIA / OEM-style company intelligence (cached JSON on Organization.settings).

Per-market location scans (geocoding + LLM) live in `location_resolver.py`,
`location_intel_service.py`, and `/api/intelligence/location/*` routes.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_json
from app.models.organizations import Organization

logger = logging.getLogger(__name__)

_TASKS: dict[str, dict[str, Any]] = {}
_CACHE: dict[str, Any] = {}


async def _synthesize_kia_report(location: str | None) -> dict[str, Any]:
    loc = f" Location emphasis: {location}." if location else ""
    system = (
        "You are an automotive industry analyst. Return ONLY valid JSON with keys: "
        "company_name, generated_at, data_freshness, executive_summary, market_position, "
        "headline_insights (array of 3 strings), quarterly_financials (array of objects with "
        "period, revenue_usd_billions, operating_profit_usd_billions, net_income_usd_billions, "
        "us_sales_units, global_sales_units, ev_sales_percentage, yoy_revenue_change_pct, "
        "yoy_us_sales_change_pct, key_events array), five_year_narrative, "
        "product_performance (array of objects with model_name, category, annual_us_sales, "
        "yoy_change_pct, avg_transaction_price, inventory_days_supply, trend, competitive_position, "
        "key_strengths, key_weaknesses arrays), rising_stars, declining_models, ev_transition_status, "
        "us_market_share_history (array of year, share_pct), us_competitive_threats, us_opportunities, "
        "location_intelligence (object or null), training_priorities, competitive_battle_cards (array). "
        "Use realistic public-market style numbers; label estimates clearly in narrative fields."
    )
    user = f"Produce a KIA America intelligence snapshot.{loc} Note: figures may be estimated."
    data = await openai_chat_json(system, user, temperature=0.25)
    if not isinstance(data, dict):
        raise ValueError("Invalid synthesis")
    data["generated_at"] = datetime.now(timezone.utc).isoformat()
    return data


def cache_key(org_id: str, company_id: str) -> str:
    return f"kia:{org_id}:{company_id}"


async def start_generate_task(org_id: str, company_id: str, location: str | None) -> str:
    task_id = str(uuid.uuid4())
    _TASKS[task_id] = {
        "status": "running",
        "progress_pct": 10,
        "org_id": org_id,
        "company_id": company_id,
    }

    async def _run():
        try:
            report = await _synthesize_kia_report(location)
            with get_db_session() as db:
                org = db.query(Organization).filter(Organization.id == org_id).first()
                if org:
                    settings = dict(org.settings or {})
                    intel = dict(settings.get("company_intelligence") or {})
                    intel[company_id] = {"report": report, "cached_at": report.get("generated_at")}
                    settings["company_intelligence"] = intel
                    org.settings = settings
                    db.flush()
            ck = cache_key(org_id, company_id)
            _CACHE[ck] = report
            _TASKS[task_id] = {"status": "complete", "progress_pct": 100, "result_key": ck}
        except Exception as e:
            logger.exception("KIA intelligence generation failed")
            _TASKS[task_id] = {"status": "failed", "progress_pct": 0, "error": str(e)}

    asyncio.create_task(_run())
    return task_id


def get_task(task_id: str) -> dict[str, Any] | None:
    return _TASKS.get(task_id)


def get_cached_report(org_id: str, company_id: str) -> dict[str, Any] | None:
    ck = cache_key(org_id, company_id)
    if ck in _CACHE:
        return _CACHE[ck]
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return None
        intel = (org.settings or {}).get("company_intelligence") or {}
        entry = intel.get(company_id) or {}
        r = entry.get("report")
        if isinstance(r, dict):
            _CACHE[ck] = r
            return r
    return None


async def location_intel(company_id: str, location: str) -> dict[str, Any]:
    system = "Return ONLY JSON for local automotive market analysis for KIA in the given city."
    user = f"City/region: {location}. company_id={company_id}"
    return await openai_chat_json(system, user, temperature=0.3)
