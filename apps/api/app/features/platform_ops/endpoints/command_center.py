from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.command_center import (
    CommandCenterAlertsOut,
    CommandCenterDetailOut,
    CommandCenterOverviewOut,
    CommandCenterStatusOut,
    DateRangeKey,
)
from app.features.platform_ops.services.command_center import details, service

router = APIRouter(prefix="/command-center")


@router.get("/overview", response_model=CommandCenterOverviewOut)
async def command_center_overview(
    range: DateRangeKey = Query("30d"),
    db: AsyncSession = Depends(get_db),
) -> CommandCenterOverviewOut:
    return await service.get_overview(db, range_key=range)


@router.get("/status", response_model=CommandCenterStatusOut)
async def command_center_status(
    db: AsyncSession = Depends(get_db),
) -> CommandCenterStatusOut:
    return await service.get_status(db)


@router.get("/alerts", response_model=CommandCenterAlertsOut)
async def command_center_alerts(
    db: AsyncSession = Depends(get_db),
) -> CommandCenterAlertsOut:
    return await service.get_alerts(db)


@router.get("/detail/{key}", response_model=CommandCenterDetailOut)
async def command_center_detail(
    key: str,
    range: DateRangeKey = Query("30d"),
    with_llm: bool = Query(False),
    db: AsyncSession = Depends(get_db),
) -> CommandCenterDetailOut:
    return await details.get_detail(db, key=key, range_key=range, with_llm=with_llm)
