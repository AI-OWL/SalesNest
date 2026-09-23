from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.reliability import (
    AuditLogListResponse,
    ErrorDiagnosticsOut,
    FeatureFlagListResponse,
    FeatureFlagToggleIn,
    FeatureFlagToggleOut,
    HealthConsoleOut,
    ReliabilityOverviewOut,
    TraceDetailOut,
    TraceSearchOut,
)
from app.features.platform_ops.services.reliability import service

router = APIRouter(prefix="/reliability")


@router.get("/overview", response_model=ReliabilityOverviewOut)
async def reliability_overview_endpoint(
    db: AsyncSession = Depends(get_db),
) -> ReliabilityOverviewOut:
    return await service.get_overview(db)


@router.get("/health", response_model=HealthConsoleOut)
async def reliability_health_endpoint(
    db: AsyncSession = Depends(get_db),
) -> HealthConsoleOut:
    return await service.get_health_console(db)


@router.get("/errors", response_model=ErrorDiagnosticsOut)
async def reliability_errors_endpoint(
    organization_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> ErrorDiagnosticsOut:
    return await service.get_error_diagnostics(db, organization_id=organization_id, limit=limit)


@router.get("/traces", response_model=TraceSearchOut)
async def reliability_trace_search_endpoint(
    q: str = Query(..., min_length=1),
    limit: int = Query(20, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
) -> TraceSearchOut:
    return await service.search_traces(db, search=q, limit=limit)


@router.get("/traces/{correlation_id}", response_model=TraceDetailOut)
async def reliability_trace_detail_endpoint(
    correlation_id: str,
    db: AsyncSession = Depends(get_db),
) -> TraceDetailOut:
    detail = await service.get_trace_detail(db, correlation_id)
    if not detail.events:
        raise HTTPException(status_code=404, detail="Trace not found")
    return detail


@router.get("/audit", response_model=AuditLogListResponse)
async def reliability_audit_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> AuditLogListResponse:
    return await service.list_audit_logs(
        db, page=page, limit=limit, category=category, search=search
    )


@router.get("/feature-flags", response_model=FeatureFlagListResponse)
async def reliability_feature_flags_endpoint(
    db: AsyncSession = Depends(get_db),
) -> FeatureFlagListResponse:
    return await service.list_feature_flags(db)


@router.patch("/feature-flags/{flag_key}", response_model=FeatureFlagToggleOut)
async def reliability_toggle_flag_endpoint(
    flag_key: str,
    payload: FeatureFlagToggleIn,
    db: AsyncSession = Depends(get_db),
) -> FeatureFlagToggleOut:
    return await service.toggle_feature_flag(
        db,
        flag_key=flag_key,
        enabled=payload.enabled,
        organization_id=str(payload.organization_id) if payload.organization_id else None,
    )
