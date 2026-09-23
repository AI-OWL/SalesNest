from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.engagement import (
    AdoptionMatrixResponse,
    BenchmarksResponse,
    EngagementOverviewOut,
    OrgEngagementListResponse,
    OrgEngagementOut,
)
from app.features.platform_ops.services.engagement import (
    get_adoption_matrix,
    get_benchmarks,
    get_org_engagement,
    get_overview,
    list_org_engagement,
)

router = APIRouter(prefix="/engagement")


@router.get("/overview", response_model=EngagementOverviewOut)
async def engagement_overview_endpoint(
    db: AsyncSession = Depends(get_db),
) -> EngagementOverviewOut:
    return await get_overview(db)


@router.get("/orgs", response_model=OrgEngagementListResponse)
async def list_org_engagement_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    risk_level: Optional[str] = Query(None),
    industry: Optional[str] = Query(None),
    at_risk_only: bool = Query(False),
    db: AsyncSession = Depends(get_db),
) -> OrgEngagementListResponse:
    return await list_org_engagement(
        db,
        page=page,
        limit=limit,
        search=search,
        risk_level=risk_level,
        industry=industry,
        at_risk_only=at_risk_only,
    )


@router.get("/orgs/{org_id}", response_model=OrgEngagementOut)
async def get_org_engagement_endpoint(
    org_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> OrgEngagementOut:
    result = await get_org_engagement(db, org_id)
    if not result:
        raise HTTPException(status_code=404, detail="Organization not found")
    return result


@router.get("/adoption", response_model=AdoptionMatrixResponse)
async def adoption_matrix_endpoint(
    db: AsyncSession = Depends(get_db),
) -> AdoptionMatrixResponse:
    return await get_adoption_matrix(db)


@router.get("/benchmarks", response_model=BenchmarksResponse)
async def benchmarks_endpoint(
    db: AsyncSession = Depends(get_db),
) -> BenchmarksResponse:
    return await get_benchmarks(db)


@router.get("/at-risk", response_model=OrgEngagementListResponse)
async def at_risk_orgs_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> OrgEngagementListResponse:
    return await list_org_engagement(
        db,
        page=page,
        limit=limit,
        search=search,
        at_risk_only=True,
    )
