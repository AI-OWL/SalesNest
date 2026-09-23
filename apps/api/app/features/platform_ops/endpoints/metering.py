from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.metering import (
    AnomaliesResponse,
    CostBreakdownResponse,
    MeteringOverviewOut,
    OrgMeteringDetailOut,
    OrgMeteringListResponse,
    TimeSeriesResponse,
    WorkflowBreakdownResponse,
    WorkflowTimeSeriesResponse,
)
from app.features.platform_ops.services.metering import (
    get_anomalies,
    get_cost_breakdown,
    get_org_metering,
    get_overview,
    get_time_series,
    get_workflow_breakdown,
    get_workflow_time_series,
    list_org_metering,
)

router = APIRouter(prefix="/metering")


@router.get("/overview", response_model=MeteringOverviewOut)
async def metering_overview_endpoint(
    db: AsyncSession = Depends(get_db),
) -> MeteringOverviewOut:
    return await get_overview(db)


@router.get("/orgs", response_model=OrgMeteringListResponse)
async def list_org_metering_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    quota_status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> OrgMeteringListResponse:
    return await list_org_metering(
        db,
        page=page,
        limit=limit,
        search=search,
        quota_status=quota_status,
    )


@router.get("/orgs/{org_id}", response_model=OrgMeteringDetailOut)
async def get_org_metering_endpoint(
    org_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> OrgMeteringDetailOut:
    result = await get_org_metering(db, org_id)
    if not result:
        raise HTTPException(status_code=404, detail="Organization not found")
    return result


@router.get("/workflows", response_model=WorkflowBreakdownResponse)
async def workflow_breakdown_endpoint(
    db: AsyncSession = Depends(get_db),
) -> WorkflowBreakdownResponse:
    return await get_workflow_breakdown(db)


@router.get("/timeseries", response_model=TimeSeriesResponse)
async def time_series_endpoint(
    days: int = Query(30, ge=7, le=90),
    organization_id: Optional[UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> TimeSeriesResponse:
    return await get_time_series(db, organization_id=organization_id, days=days)


@router.get("/anomalies", response_model=AnomaliesResponse)
async def anomalies_endpoint(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
) -> AnomaliesResponse:
    return await get_anomalies(db, limit=limit)


@router.get("/breakdown", response_model=CostBreakdownResponse)
async def cost_breakdown_endpoint(
    days: int = Query(90, ge=7, le=365),
    db: AsyncSession = Depends(get_db),
) -> CostBreakdownResponse:
    return await get_cost_breakdown(db, days=days)


@router.get("/timeseries/by-workflow", response_model=WorkflowTimeSeriesResponse)
async def workflow_time_series_endpoint(
    days: int = Query(30, ge=7, le=90),
    organization_id: Optional[UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> WorkflowTimeSeriesResponse:
    return await get_workflow_time_series(db, organization_id=organization_id, days=days)
