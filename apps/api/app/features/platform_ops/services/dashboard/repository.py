from __future__ import annotations

from typing import Any, Dict, List

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.services.engagement.repository import ORG_BASE_FILTER


async def fetch_monthly_activity(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            WITH months AS (
              SELECT generate_series(
                date_trunc('month', NOW() - INTERVAL '5 months'),
                date_trunc('month', NOW()),
                INTERVAL '1 month'
              )::date AS month_start
            ),
            new_clients AS (
              SELECT
                date_trunc('month', o.created_at)::date AS month_start,
                COUNT(*)::int AS count
              FROM organizations o
              WHERE {ORG_BASE_FILTER}
                AND o.created_at >= NOW() - INTERVAL '6 months'
              GROUP BY 1
            ),
            sessions AS (
              SELECT
                date_trunc('month', ts.started_at)::date AS month_start,
                COUNT(*)::int AS count
              FROM training_sessions ts
              JOIN profiles p ON p.id = ts.user_id
              JOIN organizations o ON o.id = p.organization_id
              WHERE {ORG_BASE_FILTER}
                AND ts.started_at >= NOW() - INTERVAL '6 months'
              GROUP BY 1
            )
            SELECT
              TO_CHAR(m.month_start, 'Mon YYYY') AS month,
              COALESCE(nc.count, 0) AS new_clients,
              COALESCE(s.count, 0) AS training_sessions
            FROM months m
            LEFT JOIN new_clients nc ON nc.month_start = m.month_start
            LEFT JOIN sessions s ON s.month_start = m.month_start
            ORDER BY m.month_start ASC
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_weekly_engagement(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            WITH weeks AS (
              SELECT generate_series(
                date_trunc('week', NOW() - INTERVAL '11 weeks'),
                date_trunc('week', NOW()),
                INTERVAL '1 week'
              )::date AS week_start
            ),
            activity AS (
              SELECT
                date_trunc('week', ts.started_at)::date AS week_start,
                COUNT(DISTINCT ts.user_id)::int AS active_users
              FROM training_sessions ts
              JOIN profiles p ON p.id = ts.user_id
              JOIN organizations o ON o.id = p.organization_id
              WHERE {ORG_BASE_FILTER}
                AND ts.started_at >= NOW() - INTERVAL '12 weeks'
              GROUP BY 1
            )
            SELECT
              TO_CHAR(w.week_start, 'Mon DD') AS week,
              COALESCE(a.active_users, 0) AS active_users
            FROM weeks w
            LEFT JOIN activity a ON a.week_start = w.week_start
            ORDER BY w.week_start ASC
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_recent_activity(db: AsyncSession, *, limit: int = 6) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              al.id::text AS id,
              al.action AS title,
              COALESCE(o.name, COALESCE(NULLIF(ap.full_name, ''), ap.email, 'System')) AS subtitle,
              al.created_at AS occurred_at,
              CASE
                WHEN al.action LIKE 'client.%' THEN '/dashboard/clients'
                WHEN al.action LIKE 'generation.%' THEN '/dashboard/generation'
                ELSE '/dashboard/reliability'
              END AS href
            FROM audit_logs al
            LEFT JOIN profiles ap ON ap.id = al.actor_profile_id
            LEFT JOIN profiles tp ON tp.id = al.target_id
            LEFT JOIN organizations o ON o.id = tp.organization_id
            ORDER BY al.created_at DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_client_growth_trend(db: AsyncSession) -> int:
    result = await db.execute(
        text(
            f"""
            SELECT
              COUNT(*) FILTER (
                WHERE o.created_at >= date_trunc('month', NOW())
              )::int AS current_month,
              COUNT(*) FILTER (
                WHERE o.created_at >= date_trunc('month', NOW() - INTERVAL '1 month')
                  AND o.created_at < date_trunc('month', NOW())
              )::int AS previous_month
            FROM organizations o
            WHERE {ORG_BASE_FILTER}
            """
        )
    )
    row = result.mappings().one()
    current = row["current_month"] or 0
    previous = row["previous_month"] or 0
    if previous == 0:
        return 100 if current > 0 else 0
    return round(((current - previous) / previous) * 100)


async def fetch_integration_errors(db: AsyncSession, *, limit: int = 10) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            SELECT
              cc.id::text AS id,
              cc.provider,
              cc.status,
              cc.last_sync_error AS error_message,
              COALESCE(cc.last_sync_at, cc.updated_at) AS occurred_at,
              o.name AS organization_name
            FROM crm_connections cc
            JOIN organizations o ON o.id = cc.organization_id
            WHERE {ORG_BASE_FILTER}
              AND cc.last_sync_error IS NOT NULL
              AND cc.last_sync_error <> ''
            ORDER BY COALESCE(cc.last_sync_at, cc.updated_at) DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_recent_clients(db: AsyncSession, *, limit: int = 10) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            SELECT
              o.id::text AS id,
              o.name AS organization_name,
              o.industry,
              o.created_at AS occurred_at
            FROM organizations o
            WHERE {ORG_BASE_FILTER}
            ORDER BY o.created_at DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    return [dict(row) for row in result.mappings().all()]
