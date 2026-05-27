"""Internal API for workplace intelligence worker callbacks + MCP reads."""

from __future__ import annotations

from typing import Any, Dict, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.features.workplace.dto import (
    WorkplaceIntelligenceRunListResponse,
    WorkplaceIntelligenceRunResponse,
)
from app.features.workplace.persistence.intelligence_data import WorkplaceIntelligenceData
from app.features.workplace.service_auth import verify_workplace_service_token
from app.features.workplace.services.intelligence_mappers import intelligence_run_to_response
from app.features.workplace.services.intelligence_publish import maybe_publish_workplace_intelligence

router = APIRouter()
_data = WorkplaceIntelligenceData()


class IntelligenceCallbackRequest(BaseModel):
    run_id: UUID
    organization_id: UUID
    ingestion_job_id: Optional[UUID] = None
    status: str = Field(
        description="pending|processing|completed|failed|discarded|awaiting_review|pending_review"
    )
    summary_signals: Dict[str, Any] = Field(default_factory=dict)
    coaching_patterns: Dict[str, Any] = Field(default_factory=dict)
    error_log: Optional[str] = None


class IntelligenceCallbackResponse(BaseModel):
    ok: bool
    run_id: UUID
    status: str


@router.get("/runs", response_model=WorkplaceIntelligenceRunListResponse)
async def internal_list_intelligence_runs(
    organization_id: UUID = Query(...),
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _: None = Depends(verify_workplace_service_token),
):
    rows, total = await _data.list_runs(
        organization_id=organization_id,
        status=status,
        limit=limit,
        offset=offset,
    )
    return WorkplaceIntelligenceRunListResponse(
        total=total,
        runs=[intelligence_run_to_response(r) for r in rows],
    )


@router.get("/runs/{run_id}", response_model=WorkplaceIntelligenceRunResponse)
async def internal_get_intelligence_run(
    run_id: UUID,
    organization_id: UUID = Query(...),
    _: None = Depends(verify_workplace_service_token),
):
    row = await _data.get_run(run_id=run_id, organization_id=organization_id)
    if not row:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Intelligence run not found")
    return intelligence_run_to_response(row)


@router.post("/callback", response_model=IntelligenceCallbackResponse)
async def intelligence_callback(
    body: IntelligenceCallbackRequest,
    _: None = Depends(verify_workplace_service_token),
):
    row = await _data.update_run(
        run_id=body.run_id,
        organization_id=body.organization_id,
        status=body.status,
        summary_signals=body.summary_signals,
        coaching_patterns=body.coaching_patterns,
        error_log=body.error_log,
    )
    if not row:
        return IntelligenceCallbackResponse(ok=False, run_id=body.run_id, status="not_found")

    if body.status == "completed":
        await maybe_publish_workplace_intelligence(
            organization_id=body.organization_id,
            run_id=body.run_id,
            status=body.status,
            summary_signals=body.summary_signals,
            coaching_patterns=body.coaching_patterns,
        )

    return IntelligenceCallbackResponse(ok=True, run_id=row.id, status=row.status)
