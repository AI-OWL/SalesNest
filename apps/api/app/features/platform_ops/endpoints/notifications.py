from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.notifications import (
    MarkAllReadResponse,
    MarkReadResponse,
    NotificationListResponse,
)
from app.features.platform_ops.services.notifications import service

router = APIRouter(prefix="/notifications")


@router.get("", response_model=NotificationListResponse)
async def list_notifications_endpoint(
    limit: int = Query(100, ge=1, le=200),
    status: Optional[str] = Query(None, pattern="^(unread|read)$"),
    db: AsyncSession = Depends(get_db),
) -> NotificationListResponse:
    return await service.list_notifications(db, limit=limit, status=status)


@router.post("/{notification_id}/read", response_model=MarkReadResponse)
async def mark_notification_read_endpoint(
    notification_id: str,
    db: AsyncSession = Depends(get_db),
) -> MarkReadResponse:
    return await service.mark_read(db, notification_id)


@router.post("/read-all", response_model=MarkAllReadResponse)
async def mark_all_notifications_read_endpoint(
    db: AsyncSession = Depends(get_db),
) -> MarkAllReadResponse:
    return await service.mark_all_read(db)
