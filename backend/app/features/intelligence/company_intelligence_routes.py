"""Hatch admin — company intelligence (KIA) generation + cache."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.database import get_db_session
from app.features.auth import AuthContext, require_admin
from app.models.company_dna import CompanyDna

from .company_intelligence import (
    get_cached_manager_brief,
    get_cached_report,
    get_task,
    location_intel,
    save_manager_brief,
    start_generate_task,
    synthesize_manager_research_brief,
)

router = APIRouter()


class GenerateIntelligenceRequest(BaseModel):
    company_id: str = Field(default="kia", min_length=1)
    force_refresh: bool = False
    location: Optional[str] = None


class GenerateIntelligenceResponse(BaseModel):
    task_id: str


def _org_dna_summary(org_id: str) -> str | None:
    with get_db_session() as db:
        row = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
        if not row:
            return None
        parts: list[str] = []
        if row.company_name:
            parts.append(f"Company: {row.company_name}")
        if row.industry:
            parts.append(f"Industry: {row.industry}")
        if row.company_description:
            parts.append(f"Description: {row.company_description[:1200]}")
        if row.icp_description:
            parts.append(f"ICP: {row.icp_description[:1200]}")
        if row.sales_methodology:
            parts.append(f"Methodology: {row.sales_methodology[:1200]}")
        if row.company_one_pager:
            parts.append(f"One-pager: {row.company_one_pager[:1200]}")
        return "\n".join(parts) if parts else None


class ResearchBriefRequest(BaseModel):
    company_id: str = Field(default="kia", min_length=1)
    force_refresh: bool = False


@router.get("/company-intelligence/research-brief/{company_id}")
async def get_manager_research_brief(
    company_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Returns cached owner/GM deep-dive brief if present and not expired."""
    brief = get_cached_manager_brief(str(auth.org_id), company_id)
    if not brief:
        raise HTTPException(status_code=404, detail="Brief not generated yet")
    return {"brief": brief}


@router.post("/company-intelligence/research-brief")
async def post_manager_research_brief(
    payload: ResearchBriefRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Synthesize a one-stop strategic brief from cached company intelligence + DNA (24h cache)."""
    org_id = str(auth.org_id)
    if not payload.force_refresh:
        hit = get_cached_manager_brief(org_id, payload.company_id)
        if hit:
            return {"status": "cached", "brief": hit}

    report = get_cached_report(org_id, payload.company_id)
    if not report:
        raise HTTPException(
            status_code=400,
            detail="Generate company intelligence first, then run the research brief.",
        )
    dna = _org_dna_summary(org_id)
    brief = await synthesize_manager_research_brief(report, dna)
    save_manager_brief(org_id, payload.company_id, brief)
    return {"status": "generated", "brief": brief}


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


# NOTE: Static paths like /research-brief must be declared before this catch-all `/{company_id}`.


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
