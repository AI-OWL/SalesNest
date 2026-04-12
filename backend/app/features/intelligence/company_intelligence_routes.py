"""Hatch admin — company intelligence (KIA) generation + cache."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.features.auth import AuthContext, require_admin

from .company_intelligence import (
    get_cached_report,
    get_task,
    location_intel,
    start_generate_task,
)

router = APIRouter()


class GenerateIntelligenceRequest(BaseModel):
    company_id: str = Field(default="kia", min_length=1)
    force_refresh: bool = False
    location: Optional[str] = None


class GenerateIntelligenceResponse(BaseModel):
    task_id: str


@router.post("/company-intelligence/generate", response_model=GenerateIntelligenceResponse)
async def generate_company_intelligence(
    payload: GenerateIntelligenceRequest,
    auth: AuthContext = Depends(require_admin()),
):
    if not payload.force_refresh:
        existing = get_cached_report(str(auth.org_id), payload.company_id)
        if existing:
            return GenerateIntelligenceResponse(task_id="ready")

    task_id = await start_generate_task(str(auth.org_id), payload.company_id, payload.location)
    return GenerateIntelligenceResponse(task_id=task_id)


@router.get("/company-intelligence/status/{task_id}")
async def intelligence_status(
    task_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    _ = auth
    t = get_task(task_id)
    if not t:
        raise HTTPException(status_code=404, detail="Unknown task")
    return {
        "status": t.get("status"),
        "progress_pct": t.get("progress_pct", 0),
        "eta_seconds": 5 if t.get("status") == "running" else 0,
    }


@router.get("/company-intelligence/{company_id}")
async def get_company_intelligence(
    company_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    r = get_cached_report(str(auth.org_id), company_id)
    if not r:
        raise HTTPException(status_code=404, detail="Report not generated yet")
    return r


@router.get("/company-intelligence/{company_id}/location")
async def get_location_intel(
    company_id: str,
    location: str = Query(..., min_length=2),
    auth: AuthContext = Depends(require_admin()),
):
    _ = auth
    return await location_intel(company_id, location)
