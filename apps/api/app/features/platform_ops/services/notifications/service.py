from __future__ import annotations

from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.notifications import (
    MarkAllReadResponse,
    MarkReadResponse,
    NotificationActionOut,
    NotificationListResponse,
    NotificationOut,
)
from app.features.platform_ops.services.notifications import repository

ACTION_LABELS = {
    "job_failure": "View jobs",
    "integration": "View reliability",
    "email_failure": "View support",
    "support": "Open support",
    "audit": "View audit",
    "in_app_report": "Open support",
    "onboarding_review": "Review client",
}


def _notification_out(row: dict) -> NotificationOut:
    href = row.get("href")
    category = row["category"]
    actions = []
    if href:
        actions.append(
            NotificationActionOut(
                id="open",
                label=ACTION_LABELS.get(category, "View"),
                href=href,
            )
        )

    return NotificationOut(
        id=row["id"],
        title=row["title"],
        body=row["body"],
        status=row["read_status"],
        created_at=row["created_at"],
        category=category,
        severity=row["severity"],
        href=href,
        actions=actions,
    )


async def list_notifications(
    db: AsyncSession,
    *,
    limit: int = 100,
    status: Optional[str] = None,
) -> NotificationListResponse:
    await repository.ensure_schema(db)
    rows, total, unread_count = await repository.list_notifications(db, limit=limit, status=status)
    await db.commit()
    items = [_notification_out(row) for row in rows]
    return NotificationListResponse(
        items=items,
        total=total,
        unread_count=unread_count,
    )


async def mark_read(db: AsyncSession, notification_id: str) -> MarkReadResponse:
    await repository.ensure_schema(db)
    await repository.mark_notification_read(db, notification_id)
    await db.commit()
    return MarkReadResponse(id=notification_id)


async def mark_all_read(db: AsyncSession) -> MarkAllReadResponse:
    await repository.ensure_schema(db)
    marked_count = await repository.mark_all_notifications_read(db)
    await db.commit()
    return MarkAllReadResponse(marked_count=marked_count)
