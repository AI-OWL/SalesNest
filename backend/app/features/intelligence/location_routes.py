"""Location intelligence API — geocoding search + per-market KIA scans (admin)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.features.auth import AuthContext, require_admin

from .location_intel_service import (
    delete_saved_location,
    get_location_task,
    list_saved_locations,
    location_key,
    save_location,
    search_result_to_dict,
    start_location_analysis,
)
from .location_resolver import LocationResolver

router = APIRouter()


class AnalyzeLocationRequest(BaseModel):
    company_id: str = Field(default="kia", min_length=1)
    display_name: str = ""
    city: str = Field(..., min_length=1)
    state: str = ""
    state_code: str = Field(..., min_length=2, max_length=2)
    metro_area: str = ""
    lat: float = 0.0
    lon: float = 0.0
    county: str = ""
    zip_codes: list[str] = Field(default_factory=list)
    force_refresh: bool = False


class SaveLocationRequest(BaseModel):
    company_id: str = Field(default="kia", min_length=1)
    key: Optional[str] = None
    display_name: str = ""
    city: str = Field(..., min_length=1)
    state: str = ""
    state_code: str = Field(..., min_length=2, max_length=2)
    metro_area: str = ""
    lat: float = 0.0
    lon: float = 0.0
    intelligence: dict[str, Any] = Field(default_factory=dict)


@router.get("/location/search")
async def search_location(
    q: str = Query(..., min_length=2, description="City, ZIP, or metro area"),
    auth: AuthContext = Depends(require_admin()),
):
    _ = auth
    resolver = LocationResolver()
    results = await resolver.resolve(q.strip())
    if not results:
        return {
            "matches": [],
            "error": "No locations found. Try a different spelling or add a state name.",
        }
    matches = []
    for r in results:
        d = search_result_to_dict(r)
        matches.append(
            {
                "display_name": d["display_name"],
                "city": d["city"],
                "state": d["state"],
                "state_code": d["state_code"],
                "metro_area": d["metro_area"],
                "lat": d["lat"],
                "lon": d["lon"],
                "is_ambiguous": d["is_ambiguous"],
                "county": d.get("county", ""),
                "zip_codes": d.get("zip_codes") or [],
            }
        )
    return {"matches": matches, "error": None}


@router.post("/location/analyze")
async def analyze_location(
    payload: AnalyzeLocationRequest,
    auth: AuthContext = Depends(require_admin()),
):
    resolved = {
        "display_name": payload.display_name
        or f"{payload.city}, {payload.state or payload.state_code}",
        "city": payload.city,
        "state": payload.state,
        "state_code": payload.state_code.upper(),
        "metro_area": payload.metro_area,
        "lat": payload.lat,
        "lon": payload.lon,
        "county": payload.county,
        "zip_codes": payload.zip_codes or [],
    }
    return start_location_analysis(
        str(auth.org_id),
        payload.company_id,
        resolved,
        force_refresh=payload.force_refresh,
    )


@router.get("/location/status/{task_id}")
async def location_analysis_status(
    task_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    _ = auth
    t = get_location_task(task_id)
    if not t:
        raise HTTPException(status_code=404, detail="Unknown task")
    return {
        "status": t.get("status"),
        "progress_pct": t.get("progress_pct", 0),
        "stage": t.get("stage", ""),
        "result": t.get("result"),
        "error": t.get("error"),
    }


@router.get("/location/saved")
async def get_saved_locations(
    company_id: str = Query(..., min_length=1),
    auth: AuthContext = Depends(require_admin()),
):
    locs = list_saved_locations(str(auth.org_id), company_id)
    return {"locations": locs}


@router.post("/location/saved")
async def post_save_location(
    payload: SaveLocationRequest,
    auth: AuthContext = Depends(require_admin()),
):
    key = payload.key or location_key(payload.city, payload.state_code)
    existing = list_saved_locations(str(auth.org_id), payload.company_id)
    has_key = any(isinstance(x, dict) and x.get("key") == key for x in existing)
    if len(existing) >= 10 and not has_key:
        raise HTTPException(
            status_code=400, detail="Maximum of 10 saved locations for this company."
        )
    entry = {
        "key": key,
        "display_name": payload.display_name or f"{payload.city}, {payload.state_code}",
        "city": payload.city,
        "state": payload.state,
        "state_code": payload.state_code.upper(),
        "metro_area": payload.metro_area,
        "lat": payload.lat,
        "lon": payload.lon,
        "intelligence": payload.intelligence,
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }
    try:
        out = save_location(str(auth.org_id), payload.company_id, entry, max_locations=10)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    return out


@router.delete("/location/saved/{location_key:path}")
async def remove_saved_location(
    location_key: str,
    company_id: str = Query(..., min_length=1),
    auth: AuthContext = Depends(require_admin()),
):
    ok = delete_saved_location(str(auth.org_id), company_id, location_key)
    if not ok:
        raise HTTPException(status_code=404, detail="Location not found")
    return {"ok": True}
