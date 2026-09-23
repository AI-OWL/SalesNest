from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.dashboard import DashboardOverviewOut, KpiDetailOut
from app.features.platform_ops.services.dashboard import service

router = APIRouter(prefix="/dashboard")


@router.get("/overview", response_model=DashboardOverviewOut)
async def dashboard_overview_endpoint(
    db: AsyncSession = Depends(get_db),
) -> DashboardOverviewOut:
    return await service.get_overview(db)


@router.get("/kpi/{key}", response_model=KpiDetailOut)
async def dashboard_kpi_detail_endpoint(
    key: str,
    db: AsyncSession = Depends(get_db),
) -> KpiDetailOut:
    detail = await service.get_kpi_detail(db, key)
    if not detail:
        raise HTTPException(status_code=404, detail="Unknown KPI key")
    return detail
