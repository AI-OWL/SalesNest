from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.client import ClientUsageOut


async def get_usage(db: AsyncSession, org_id: UUID) -> ClientUsageOut:
    result = await db.execute(
        text(
            """
            SELECT
              COUNT(ts.id)::int AS total_sessions,
              COUNT(ts.id) FILTER (WHERE ts.status = 'completed')::int AS completed_sessions,
              COUNT(DISTINCT p.id)::int AS active_members,
              MAX(GREATEST(ts.started_at, p.updated_at)) AS last_activity
            FROM profiles p
            LEFT JOIN training_sessions ts ON ts.user_id = p.id
            WHERE p.organization_id = :org_id
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().one()
    return ClientUsageOut(
        total_training_sessions=row["total_sessions"] or 0,
        completed_sessions=row["completed_sessions"] or 0,
        active_team_members=row["active_members"] or 0,
        last_activity_at=row["last_activity"],
    )


async def get_last_logins(db: AsyncSession, user_ids: List[UUID]) -> Dict[str, Optional[datetime]]:
    if not user_ids:
        return {}

    placeholders = ", ".join(f":id_{i}" for i in range(len(user_ids)))
    params = {f"id_{i}": str(uid) for i, uid in enumerate(user_ids)}

    result = await db.execute(
        text(
            f"""
            SELECT
              p.id::text AS id,
              GREATEST(
                p.updated_at,
                ug.last_activity_at,
                ug.last_login_date::timestamptz
              ) AS last_login_at
            FROM profiles p
            LEFT JOIN user_gamification ug ON ug.user_id = p.id
            WHERE p.id IN ({placeholders})
            """
        ),
        params,
    )
    return {row["id"]: row["last_login_at"] for row in result.mappings().all()}


async def get_subscription_for_org(db: AsyncSession, org_id: UUID) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            SELECT s.plan_type, s.status, s.current_period_end, s.cancel_at_period_end
            FROM subscriptions s
            JOIN profiles p ON p.id = s.user_id
            WHERE p.organization_id = :org_id AND p.role = 'admin'
            ORDER BY s.created_at DESC NULLS LAST
            LIMIT 1
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().first()
    if not row:
        return {
            "plan_type": "free",
            "status": "active",
            "current_period_end": None,
            "cancel_at_period_end": False,
        }
    return dict(row)


async def get_integrations(db: AsyncSession, org_id: UUID) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT id, provider, status, connection_kind, last_sync_at, last_sync_status
            FROM crm_connections
            WHERE organization_id = :org_id
            ORDER BY created_at DESC
            """
        ),
        {"org_id": str(org_id)},
    )
    return [dict(row) for row in result.mappings().all()]


async def get_onboarding(db: AsyncSession, org_id: UUID) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            SELECT completed, completed_at, created_at
            FROM organization_onboarding
            WHERE organization_id = :org_id
            ORDER BY created_at DESC
            LIMIT 1
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().first()
    if not row:
        return {"completed": False, "completed_at": None, "started_at": None}
    return {
        "completed": row["completed"],
        "completed_at": row["completed_at"],
        "started_at": row["created_at"],
    }


async def get_admin_onboarding_data(db: AsyncSession, org_id: UUID) -> Optional[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT onboarding_data
            FROM profiles
            WHERE organization_id = :org_id AND role = 'admin'
            ORDER BY created_at ASC
            LIMIT 1
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().first()
    if not row:
        return None
    data = row.get("onboarding_data")
    return dict(data) if isinstance(data, dict) else None


async def get_pending_invitations(db: AsyncSession, org_id: UUID) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT id, email, role, status, created_at, expires_at
            FROM team_invitations
            WHERE organization_id = :org_id AND status = 'pending'
            ORDER BY created_at DESC
            """
        ),
        {"org_id": str(org_id)},
    )
    return [dict(row) for row in result.mappings().all()]
