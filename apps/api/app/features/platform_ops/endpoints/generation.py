from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.generation import (
    GenerationJobsListResponse,
    GenerationOverviewOut,
    JobActionResponse,
    JobBulkActionRequest,
    JobBulkActionResponse,
    ModuleRegenerateResponse,
    QualityIssuesResponse,
    QueueTelemetryOut,
)
from app.features.platform_ops.services.generation import (
    bulk_job_action,
    cancel_job,
    get_overview,
    get_quality_issues,
    get_telemetry,
    list_jobs,
    regenerate_module,
    retry_job,
)

router = APIRouter(prefix="/generation")


@router.get("/overview", response_model=GenerationOverviewOut)
async def generation_overview_endpoint(
    db: AsyncSession = Depends(get_db),
) -> GenerationOverviewOut:
    return await get_overview(db)


@router.get("/telemetry", response_model=QueueTelemetryOut)
async def generation_telemetry_endpoint(
    db: AsyncSession = Depends(get_db),
) -> QueueTelemetryOut:
    return await get_telemetry(db)


@router.get("/jobs", response_model=GenerationJobsListResponse)
async def list_generation_jobs_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    organization_id: Optional[str] = Query(None),
    inbox: bool = Query(False),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> GenerationJobsListResponse:
    return await list_jobs(
        db,
        page=page,
        limit=limit,
        status=status,
        source=source,
        organization_id=organization_id,
        inbox_only=inbox,
        search=search,
    )


@router.get("/quality", response_model=QualityIssuesResponse)
async def quality_issues_endpoint(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> QualityIssuesResponse:
    return await get_quality_issues(db, limit=limit)


@router.post("/jobs/bulk", response_model=JobBulkActionResponse)
async def bulk_job_action_endpoint(
    payload: JobBulkActionRequest,
    db: AsyncSession = Depends(get_db),
) -> JobBulkActionResponse:
    return await bulk_job_action(db, payload.action, payload.job_ids)


@router.post("/jobs/{job_id}/retry", response_model=JobActionResponse)
async def retry_job_endpoint(
    job_id: str,
    db: AsyncSession = Depends(get_db),
) -> JobActionResponse:
    try:
        return await retry_job(db, job_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/jobs/{job_id}/cancel", response_model=JobActionResponse)
async def cancel_job_endpoint(
    job_id: str,
    db: AsyncSession = Depends(get_db),
) -> JobActionResponse:
    try:
        return await cancel_job(db, job_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/modules/{module_id}/regenerate", response_model=ModuleRegenerateResponse)
async def regenerate_module_endpoint(
    module_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> ModuleRegenerateResponse:
    try:
        return await regenerate_module(db, module_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
