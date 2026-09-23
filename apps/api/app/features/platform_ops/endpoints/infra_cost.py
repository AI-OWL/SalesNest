from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.infra_cost import (
    DbTelemetryOut,
    InfraCostOverviewOut,
    InfraKpiDetailOut,
)
from app.features.platform_ops.services.infra_cost import get_kpi_detail, get_overview
from app.features.platform_ops.services.infra_cost.db_telemetry import get_db_telemetry

router = APIRouter(prefix="/infra-cost")


@router.get("/overview", response_model=InfraCostOverviewOut)
async def infra_cost_overview(db: AsyncSession = Depends(get_db)) -> InfraCostOverviewOut:
    return await get_overview(db)


@router.get("/db", response_model=DbTelemetryOut)
async def infra_cost_db_telemetry(db: AsyncSession = Depends(get_db)) -> DbTelemetryOut:
    """Postgres reads/writes, storage, cost/hit, and client IPs for SalesNest DB."""
    return await get_db_telemetry(db)


@router.get("/kpis/{key}", response_model=InfraKpiDetailOut)
async def infra_cost_kpi_detail(
    key: str,
    db: AsyncSession = Depends(get_db),
) -> InfraKpiDetailOut:
    detail = await get_kpi_detail(db, key)
    if not detail:
        raise HTTPException(status_code=404, detail="Unknown infra cost KPI")
    return detail
