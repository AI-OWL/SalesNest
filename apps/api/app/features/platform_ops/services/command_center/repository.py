"""SQL helpers for Command Center — finance, people, incidents, error heat."""

from __future__ import annotations

from typing import Any, Dict, List

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.services.engagement.repository import ORG_BASE_FILTER


async def fetch_billing_orgs(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            SELECT
              o.id::text AS org_id,
              o.name,
              o.created_at,
              COALESCE(ba.plan_type, 'none') AS plan_type,
              COALESCE(ba.seat_quantity, 0)::int AS seats,
              COALESCE(ba.subscription_status, 'none') AS subscription_status,
              COALESCE(ba.billing_interval, 'month') AS billing_interval
            FROM organizations o
            LEFT JOIN billing_accounts ba ON ba.organization_id = o.id
            WHERE {ORG_BASE_FILTER}
            ORDER BY o.created_at ASC
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_lifecycle_counts(db: AsyncSession) -> Dict[str, int]:
    result = await db.execute(
        text(
            f"""
            SELECT
              COUNT(*) FILTER (
                WHERE COALESCE(o.settings->>'invite_sent_at', '') = ''
              )::int AS leads,
              COUNT(*) FILTER (
                WHERE COALESCE(o.settings->>'invite_sent_at', '') <> ''
                  AND COALESCE(ob.completed, false) = false
              )::int AS onboarding,
              COUNT(*) FILTER (
                WHERE COALESCE(ob.completed, false) = true
              )::int AS onboarded
            FROM organizations o
            LEFT JOIN LATERAL (
              SELECT completed
              FROM organization_onboarding oo
              WHERE oo.organization_id = o.id
              ORDER BY oo.completed_at DESC NULLS LAST, oo.created_at DESC
              LIMIT 1
            ) ob ON true
            WHERE {ORG_BASE_FILTER}
            """
        )
    )
    row = result.mappings().one()
    return {k: int(row[k] or 0) for k in ("leads", "onboarding", "onboarded")}


async def fetch_archived_count(db: AsyncSession) -> int:
    result = await db.execute(
        text(
            """
            SELECT COUNT(*)::int AS n
            FROM organizations o
            WHERE (o.settings->>'archived') = 'true'
            """
        )
    )
    return int(result.scalar() or 0)


async def fetch_headcount(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            SELECT
              CASE
                WHEN p.role IN ('owner', 'admin') THEN 'Client ops'
                WHEN p.role IN ('salesrep', 'rep', 'manager') THEN 'Sales'
                WHEN p.role IN ('salesnest-admin', 'salesnest_admin') THEN 'Platform'
                ELSE 'Other'
              END AS department,
              COUNT(*) FILTER (
                WHERE GREATEST(
                  p.updated_at,
                  ug.last_activity_at,
                  ug.last_login_date::timestamptz
                ) >= NOW() - INTERVAL '30 days'
              )::int AS active_seats,
              COUNT(*) FILTER (
                WHERE GREATEST(
                  p.updated_at,
                  ug.last_activity_at,
                  ug.last_login_date::timestamptz
                ) IS NULL
                OR GREATEST(
                  p.updated_at,
                  ug.last_activity_at,
                  ug.last_login_date::timestamptz
                ) < NOW() - INTERVAL '30 days'
              )::int AS inactive_seats
            FROM profiles p
            JOIN organizations o ON o.id = p.organization_id
            LEFT JOIN user_gamification ug ON ug.user_id = p.id
            WHERE {ORG_BASE_FILTER}
              AND p.role IS DISTINCT FROM 'salesnest-admin'
            GROUP BY 1
            ORDER BY 1
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_monthly_headcount(db: AsyncSession) -> List[Dict[str, Any]]:
    """Monthly headcount / hires with one seats CTE (no org join × 24)."""
    result = await db.execute(
        text(
            f"""
            WITH months AS (
              SELECT generate_series(
                date_trunc('month', NOW() - INTERVAL '11 months'),
                date_trunc('month', NOW()),
                INTERVAL '1 month'
              )::date AS month_start
            ),
            seats AS (
              SELECT p.created_at
              FROM profiles p
              JOIN organizations o ON o.id = p.organization_id
              WHERE {ORG_BASE_FILTER}
                AND p.role IS DISTINCT FROM 'salesnest-admin'
            )
            SELECT
              TO_CHAR(m.month_start, 'Mon YYYY') AS month,
              (
                SELECT COUNT(*)::int FROM seats s
                WHERE s.created_at < (m.month_start + INTERVAL '1 month')
              ) AS headcount,
              (
                SELECT COUNT(*)::int FROM seats s
                WHERE s.created_at >= m.month_start
                  AND s.created_at < (m.month_start + INTERVAL '1 month')
              ) AS hires
            FROM months m
            ORDER BY m.month_start ASC
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_job_failures_heatmap(db: AsyncSession, *, days: int = 14) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              COALESCE(NULLIF(mj.source, ''), 'job') AS model,
              TO_CHAR(mj.created_at::date, 'MM-DD') AS day,
              COUNT(*)::int AS failures
            FROM module_jobs mj
            WHERE mj.status = 'failed'
              AND mj.created_at >= NOW() - make_interval(days => :days)
            GROUP BY 1, 2
            ORDER BY 2 ASC, 1 ASC
            """
        ),
        {"days": days},
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_daily_failures(db: AsyncSession, *, days: int = 30) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            WITH days AS (
              SELECT generate_series(
                CURRENT_DATE - (:days - 1),
                CURRENT_DATE,
                INTERVAL '1 day'
              )::date AS day
            ),
            fails AS (
              SELECT mj.created_at::date AS day, COUNT(*)::int AS n
              FROM module_jobs mj
              WHERE mj.status = 'failed'
                AND mj.created_at >= CURRENT_DATE - (:days - 1)
              GROUP BY 1
            ),
            sync_err AS (
              SELECT COALESCE(cc.last_sync_at, cc.updated_at)::date AS day, COUNT(*)::int AS n
              FROM crm_connections cc
              WHERE cc.last_sync_error IS NOT NULL
                AND cc.last_sync_error <> ''
                AND COALESCE(cc.last_sync_at, cc.updated_at) >= CURRENT_DATE - (:days - 1)
              GROUP BY 1
            )
            SELECT
              TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
              TO_CHAR(d.day, 'Mon DD') AS label,
              COALESCE(f.n, 0) AS job_failures,
              COALESCE(s.n, 0) AS integration_errors
            FROM days d
            LEFT JOIN fails f ON f.day = d.day
            LEFT JOIN sync_err s ON s.day = d.day
            ORDER BY d.day ASC
            """
        ),
        {"days": days},
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_incidents(db: AsyncSession, *, days: int = 14) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT * FROM (
              SELECT
                mj.id::text AS id,
                'P1' AS severity,
                COALESCE(NULLIF(mj.source, ''), 'generation') AS service,
                COALESCE(LEFT(mj.error, 120), 'Generation job failed') AS title,
                mj.created_at AS opened_at,
                NULL::timestamptz AS resolved_at,
                '/ops/generation' AS href
              FROM module_jobs mj
              WHERE mj.status = 'failed'
                AND mj.created_at >= NOW() - make_interval(days => :days)

              UNION ALL

              SELECT
                cc.id::text,
                'P2',
                COALESCE(cc.provider, 'crm'),
                COALESCE(LEFT(cc.last_sync_error, 120), 'CRM sync error'),
                COALESCE(cc.last_sync_at, cc.created_at),
                NULL::timestamptz,
                '/ops/reliability'
              FROM crm_connections cc
              WHERE cc.last_sync_error IS NOT NULL
                AND cc.last_sync_error <> ''
            ) incidents
            ORDER BY opened_at DESC
            LIMIT 40
            """
        ),
        {"days": days},
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_db_gauge(db: AsyncSession) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            SELECT
              numbackends::int AS connections,
              (SELECT COUNT(*)::int FROM pg_stat_activity WHERE state = 'active') AS active_queries
            FROM pg_stat_database
            WHERE datname = current_database()
            """
        )
    )
    row = result.mappings().first()
    return dict(row) if row else {"connections": 0, "active_queries": 0}


async def fetch_client_growth_months(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            WITH months AS (
              SELECT generate_series(
                date_trunc('month', NOW() - INTERVAL '11 months'),
                date_trunc('month', NOW()),
                INTERVAL '1 month'
              )::date AS month_start
            )
            SELECT
              TO_CHAR(m.month_start, 'Mon YYYY') AS month,
              m.month_start,
              (
                SELECT COUNT(*)::int
                FROM organizations o
                WHERE {ORG_BASE_FILTER}
                  AND o.created_at < (m.month_start + INTERVAL '1 month')
              ) AS cumulative_clients,
              (
                SELECT COUNT(*)::int
                FROM organizations o
                WHERE {ORG_BASE_FILTER}
                  AND o.created_at >= m.month_start
                  AND o.created_at < (m.month_start + INTERVAL '1 month')
              ) AS net_new
            FROM months m
            ORDER BY m.month_start ASC
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]
