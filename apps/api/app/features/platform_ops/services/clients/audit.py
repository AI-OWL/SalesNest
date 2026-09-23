from __future__ import annotations

import json
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def write_audit_log(
    db: AsyncSession,
    *,
    action: str,
    target_id: Optional[UUID] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    payload = metadata or {}
    await db.execute(
        text(
            """
            INSERT INTO audit_logs (action, target_id, metadata, details)
            VALUES (:action, CAST(:target_id AS uuid), CAST(:metadata AS jsonb), CAST(:details AS jsonb))
            """
        ),
        {
            "action": action,
            "target_id": str(target_id) if target_id else None,
            "metadata": json.dumps(payload),
            "details": json.dumps(payload),
        },
    )
