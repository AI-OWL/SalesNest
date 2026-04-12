"""
Dynamic per-location KIA market intelligence (cached, org-scoped).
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

from .location_resolver import LocationSearchResult

logger = logging.getLogger(__name__)

_LOCATION_TASKS: dict[str, dict[str, Any]] = {}
_MEM_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}

CACHE_TTL_SEC = 48 * 3600
SETTINGS_CACHE_KEY = "location_intel_cache_v1"
SETTINGS_SAVED_KEY = "location_intel_saved_v1"


def _now() -> float:
    return datetime.now(timezone.utc).timestamp()


def _cache_mem_key(org_id: str, company_id: str, city: str, state_code: str) -> str:
    return f"{org_id}|{company_id}|{city.strip().lower()}|{state_code.strip().lower()}"


def _get_mem_cache(key: str) -> dict[str, Any] | None:
    ent = _MEM_CACHE.get(key)
    if not ent:
        return None
    exp, data = ent
    if _now() > exp:
        _MEM_CACHE.pop(key, None)
        return None
    return data


def _set_mem_cache(key: str, data: dict[str, Any]) -> None:
    _MEM_CACHE[key] = (_now() + CACHE_TTL_SEC, data)


def _settings_cache_get(
    org_id: str, company_id: str, city: str, state_code: str
) -> dict[str, Any] | None:
    key = _cache_mem_key(org_id, company_id, city, state_code)
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return None
        blob = (org.settings or {}).get(SETTINGS_CACHE_KEY) or {}
        if not isinstance(blob, dict):
            return None
        entry = blob.get(key)
        if not isinstance(entry, dict):
            return None
        exp = entry.get("expires_at")
        if isinstance(exp, (int, float)) and _now() > float(exp):
            return None
        r = entry.get("result")
        return r if isinstance(r, dict) else None


def _settings_cache_set(
    org_id: str, company_id: str, city: str, state_code: str, result: dict[str, Any]
) -> None:
    key = _cache_mem_key(org_id, company_id, city, state_code)
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            return
        settings = dict(org.settings or {})
        blob = dict(settings.get(SETTINGS_CACHE_KEY) or {})
        blob[key] = {
            "result": result,
            "cached_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": _now() + CACHE_TTL_SEC,
        }
        settings[SETTINGS_CACHE_KEY] = blob
        org.settings = settings
        db.flush()


def invalidate_location_cache(org_id: str, company_id: str, city: str, state_code: str) -> None:
    """Drop mem + persisted cache so the next scan runs a fresh LLM call."""
    key = _cache_mem_key(org_id, company_id, city, state_code)
    _MEM_CACHE.pop(key, None)
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return
        settings = dict(org.settings or {})
        blob = dict(settings.get(SETTINGS_CACHE_KEY) or {})
        if key in blob:
            del blob[key]
            settings[SETTINGS_CACHE_KEY] = blob
            org.settings = settings
            db.flush()


def get_cached_location_intel(
    org_id: str, company_id: str, city: str, state_code: str
) -> dict[str, Any] | None:
    k = _cache_mem_key(org_id, company_id, city, state_code)
    hit = _get_mem_cache(k)
    if hit:
        return hit
    hit = _settings_cache_get(org_id, company_id, city, state_code)
    if hit:
        _set_mem_cache(k, hit)
    return hit


def location_key(city: str, state_code: str) -> str:
    safe_city = (
        "".join(c if c.isalnum() or c in " _-" else "" for c in city)
        .strip()
        .replace(" ", "_")
        .lower()
    )
    return f"{safe_city}_{state_code.strip().lower()}"[:120]


def _saved_blob(org_id: str) -> dict[str, Any]:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return {}
        b = (org.settings or {}).get(SETTINGS_SAVED_KEY)
        return b if isinstance(b, dict) else {}


def _write_saved_blob(org_id: str, blob: dict[str, Any]) -> None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            return
        settings = dict(org.settings or {})
        settings[SETTINGS_SAVED_KEY] = blob
        org.settings = settings
        db.flush()


def list_saved_locations(org_id: str, company_id: str) -> list[dict[str, Any]]:
    blob = _saved_blob(org_id)
    per_company = blob.get(company_id)
    if not isinstance(per_company, list):
        return []
    return [x for x in per_company if isinstance(x, dict)]


def save_location(
    org_id: str,
    company_id: str,
    entry: dict[str, Any],
    max_locations: int = 10,
) -> dict[str, Any]:
    key = str(entry.get("key") or "")
    if not key:
        raise ValueError("missing key")
    blob = _saved_blob(org_id)
    raw_items = blob.get(company_id) or []
    if not isinstance(raw_items, list):
        raw_items = []
    out: list[dict[str, Any]] = []
    for item in raw_items:
        if isinstance(item, dict) and item.get("key") == key:
            continue
        out.append(item)
    out.append(entry)
    if len(out) > max_locations:
        out = out[-max_locations:]
    blob[company_id] = out
    _write_saved_blob(org_id, blob)
    return {"ok": True, "locations": out}


def delete_saved_location(org_id: str, company_id: str, location_key: str) -> bool:
    blob = _saved_blob(org_id)
    lst = list(blob.get(company_id) or [])
    if not isinstance(lst, list):
        return False
    new_lst = [x for x in lst if isinstance(x, dict) and x.get("key") != location_key]
    if len(new_lst) == len(lst):
        return False
    blob[company_id] = new_lst
    _write_saved_blob(org_id, blob)
    return True


def search_result_to_dict(r: LocationSearchResult) -> dict[str, Any]:
    return {
        "display_name": r.display_name,
        "city": r.city,
        "county": r.county,
        "state": r.state,
        "state_code": r.state_code,
        "zip_codes": list(r.zip_codes or []),
        "lat": r.lat,
        "lon": r.lon,
        "metro_area": r.metro_area,
        "is_ambiguous": r.is_ambiguous,
        "alternatives": r.alternatives,
    }


async def synthesize_location_intelligence(resolved: dict[str, Any]) -> dict[str, Any]:
    """LLM synthesis for one resolved US location (no live web search; estimates allowed)."""
    city = str(resolved.get("city") or "")
    state = str(resolved.get("state") or "")
    state_code = str(resolved.get("state_code") or "")
    metro = str(resolved.get("metro_area") or "")
    lat = float(resolved.get("lat") or 0)
    lon = float(resolved.get("lon") or 0)
    county = str(resolved.get("county") or "")
    display = str(resolved.get("display_name") or f"{city}, {state}")
    zips = resolved.get("zip_codes") or []

    system = (
        "You are a senior automotive market analyst for KIA dealership strategy in the United States. "
        "Return ONLY valid JSON. Use realistic estimates where public data is unavailable; label estimates "
        "in narrative fields. Be specific to the named city and state — never generic US advice."
    )
    user = f"""LOCATION: {city}, {state} ({state_code})
Metro / region context: {metro}
County: {county}
Coordinates: {lat:.5f}, {lon:.5f}
ZIP hints: {zips}
Display label: {display}

Produce a comprehensive KIA local market intelligence JSON with EXACTLY these top-level keys and types.
Be specific to this city/metro — include realistic estimates; note "estimate" in narrative strings where needed.

Core:
- query (string): short echo of user intent
- display_name (string)
- city, county, state, state_code, metro_area (strings)
- zip_codes (array of strings)
- lat, lon (numbers)
- generated_at (ISO-8601 string)
- data_sources (array of strings, include "LLM synthesis" and "geocoding")

AI narrative (required — these are the primary insights for the GM):
- local_demand_overview (string, 5-8 sentences: who buys here, what moves, seasonality, price bands)
- local_strategic_brief (string, 4-6 sentences: where KIA can win vs lose in THIS market)
- competitor_landscape_narrative (string, 3-5 sentences: dominant brands/dealers nearby, conquest angles)

Demand & budgets:
- typical_buyer_budget_range_usd (string, e.g. "$28k–$45k sweet spot for new non-luxury")
- budget_distribution (array of objects: range_label string, estimated_share_pct number, typical_vehicle_examples string)
- customer_priorities (array of 6-10 strings: what shoppers care about locally — payment, warranty, EV, space, etc.)
- hot_selling_locally (array of objects: segment_or_model string, momentum string, kia_relevance string)

Demographics & economy:
- population (integer)
- avg_household_income (integer)
- median_age (number)
- homeownership_rate_pct (number)
- unemployment_rate_pct (number)
- primary_industries (array of 4 strings)
- notable_employers (array of strings — real or plausible for the area)
- commuter_pct (number)

Vehicle market:
- new_vehicle_registrations_annual (integer or null)
- top_vehicle_segments (array of objects with segment string, share_pct number)
- avg_vehicle_transaction_price (integer)
- ev_adoption_rate_pct (number)
- ev_infrastructure_notes (string)
- federal_ev_incentive_eligible_pct (number)

Kia:
- kia_market_share_pct (number, estimate for metro/county if city-level unknown)
- kia_dealers_in_area (array of objects: name, address, distance_miles, estimated_volume, notes)
- recommended_models (array of objects: model, reason, priority)

Competition:
- top_competitors_local (array of objects: brand, dealers_count, threat_level, why)
- conquest_targets (array of objects: from_brand, target_model, reason)

Marketing:
- marketing_budget_range (string)
- top_channels (array of objects: channel, reason)
- target_zip_codes (array of strings)
- seasonal_peaks (array of objects: period, models_to_push array of strings, why)
- local_events_opportunities (array of strings)

Sales:
- avg_days_to_close (integer)
- top_objections (array of objects: objection, why_local, counter)
- cultural_notes (string)
- price_sensitivity (one of: "low", "medium", "high")

Scores:
- opportunity_score (integer 1-100)
- opportunity_grade (string like A+, B, etc.)
- opportunity_summary (string, 3-4 sentences)

Training:
- local_training_priorities (array of strings)

All numeric fields must be present with reasonable non-zero values except where null is allowed."""

    try:
        data = await asyncio.wait_for(
            openai_chat_json(system, user, temperature=0.28, timeout=90.0),
            timeout=95.0,
        )
    except (asyncio.TimeoutError, Exception) as e:
        logger.warning("Location intelligence LLM failed: %s", e)
        return _partial_location_intel(resolved, str(e))

    if not isinstance(data, dict):
        return _partial_location_intel(resolved, "invalid response")

    data.setdefault("query", display)
    data.setdefault("display_name", f"{city}, {state} ({metro})" if metro else f"{city}, {state}")
    data["city"] = city
    data["county"] = county
    data["state"] = state
    data["state_code"] = state_code
    data["metro_area"] = metro
    data["lat"] = lat
    data["lon"] = lon
    data["zip_codes"] = zips if isinstance(zips, list) else []
    data["generated_at"] = datetime.now(timezone.utc).isoformat()
    ds = data.get("data_sources")
    if not isinstance(ds, list):
        ds = []
    if "LLM synthesis" not in ds:
        ds.append("LLM synthesis")
    data["data_sources"] = ds
    for k in (
        "local_demand_overview",
        "local_strategic_brief",
        "competitor_landscape_narrative",
        "typical_buyer_budget_range_usd",
    ):
        data.setdefault(k, "")
    for k in ("budget_distribution", "customer_priorities", "hot_selling_locally"):
        if not isinstance(data.get(k), list):
            data[k] = []
    return data


def _partial_location_intel(resolved: dict[str, Any], err: str) -> dict[str, Any]:
    city = str(resolved.get("city") or "Unknown")
    state = str(resolved.get("state") or "")
    state_code = str(resolved.get("state_code") or "")
    now = datetime.now(timezone.utc).isoformat()
    err_short = err[:200] if err else "unknown error"
    return {
        "query": f"{city}, {state}",
        "display_name": str(resolved.get("display_name") or f"{city}, {state}"),
        "city": city,
        "county": str(resolved.get("county") or ""),
        "state": state,
        "state_code": state_code,
        "metro_area": str(resolved.get("metro_area") or ""),
        "lat": float(resolved.get("lat") or 0),
        "lon": float(resolved.get("lon") or 0),
        "zip_codes": resolved.get("zip_codes") or [],
        "generated_at": now,
        "data_sources": ["partial", "geocoding", err_short],
        "local_demand_overview": "",
        "local_strategic_brief": "",
        "competitor_landscape_narrative": "",
        "typical_buyer_budget_range_usd": "",
        "budget_distribution": [],
        "customer_priorities": [],
        "hot_selling_locally": [],
        "population": 0,
        "avg_household_income": 0,
        "median_age": 0.0,
        "homeownership_rate_pct": 0.0,
        "unemployment_rate_pct": 0.0,
        "primary_industries": [],
        "notable_employers": [],
        "commuter_pct": 0.0,
        "new_vehicle_registrations_annual": None,
        "top_vehicle_segments": [],
        "avg_vehicle_transaction_price": 0,
        "ev_adoption_rate_pct": 0.0,
        "ev_infrastructure_notes": "Analysis did not complete — use Retry scan.",
        "federal_ev_incentive_eligible_pct": 0.0,
        "kia_market_share_pct": 0.0,
        "kia_dealers_in_area": [],
        "recommended_models": [],
        "top_competitors_local": [],
        "conquest_targets": [],
        "marketing_budget_range": "—",
        "top_channels": [],
        "target_zip_codes": [],
        "seasonal_peaks": [],
        "local_events_opportunities": [],
        "avg_days_to_close": 0,
        "top_objections": [],
        "cultural_notes": "",
        "price_sensitivity": "medium",
        "opportunity_score": 50,
        "opportunity_grade": "C",
        "opportunity_summary": f"Partial intelligence only. Reason: {err_short}. Tap Retry scan.",
        "local_training_priorities": ["Objection handling", "Discovery", "EV positioning"],
    }


async def run_location_analysis_task(
    task_id: str,
    org_id: str,
    company_id: str,
    resolved: dict[str, Any],
) -> None:
    stages = [
        (15, "Resolving location data…"),
        (30, "Analyzing demographics…"),
        (50, "Scanning competitive landscape…"),
        (65, "Building marketing recommendations…"),
        (80, "Generating sales insights…"),
        (92, "Finalizing report…"),
    ]
    city = str(resolved.get("city") or "")
    state_code = str(resolved.get("state_code") or "")

    def progress(i: int, msg: str) -> None:
        if task_id in _LOCATION_TASKS:
            _LOCATION_TASKS[task_id].update({"status": "running", "progress_pct": i, "stage": msg})

    try:
        for pct, msg in stages:
            progress(pct, msg)
            await asyncio.sleep(0.05)

        result = await synthesize_location_intelligence(resolved)
        _set_mem_cache(_cache_mem_key(org_id, company_id, city, state_code), result)
        _settings_cache_set(org_id, company_id, city, state_code, result)

        _LOCATION_TASKS[task_id] = {
            "status": "complete",
            "progress_pct": 100,
            "stage": "Complete",
            "result": result,
        }
    except Exception as e:
        logger.exception("Location analysis failed")
        _LOCATION_TASKS[task_id] = {
            "status": "failed",
            "progress_pct": 0,
            "stage": "Failed",
            "error": str(e),
        }


def start_location_analysis(
    org_id: str,
    company_id: str,
    resolved: dict[str, Any],
    force_refresh: bool = False,
) -> dict[str, Any]:
    city = str(resolved.get("city") or "")
    state_code = str(resolved.get("state_code") or "")
    if force_refresh:
        invalidate_location_cache(org_id, company_id, city, state_code)
    else:
        cached = get_cached_location_intel(org_id, company_id, city, state_code)
        if cached:
            return {"status": "cached", "task_id": None, "result": cached}

    task_id = str(uuid.uuid4())
    _LOCATION_TASKS[task_id] = {
        "status": "running",
        "progress_pct": 5,
        "stage": "Starting location scan…",
    }

    async def _run() -> None:
        await run_location_analysis_task(task_id, org_id, company_id, resolved)

    asyncio.create_task(_run())
    return {"status": "started", "task_id": task_id}


def get_location_task(task_id: str) -> dict[str, Any] | None:
    return _LOCATION_TASKS.get(task_id)
