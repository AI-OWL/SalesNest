from __future__ import annotations

from typing import Any, Dict, List, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.services.generation.repository import (
    STALLED_QUEUED_MINUTES,
    STALLED_RUNNING_MINUTES,
)

AUDIT_CATEGORY_SQL = """
CASE
  WHEN al.action ILIKE '%impersonat%' THEN 'impersonation'
  WHEN al.action ILIKE '%retri%' THEN 'retry'
  WHEN al.action ILIKE '%export%' THEN 'export'
  WHEN al.action ILIKE '%role%' THEN 'role_change'
  WHEN al.action ILIKE '%credential%'
    OR al.action ILIKE '%archived%'
    OR al.action ILIKE '%cancel%'
    OR al.action ILIKE '%fail%'
    OR al.action ILIKE '%error%'
    OR (al.metadata->>'severity') IN ('error', 'critical')
    THEN 'critical'
  ELSE 'general'
END
"""

NOTIFICATION_EVENTS_CTE = f"""
WITH notification_events AS (
  SELECT
    ('job_failure:' || mj.id) AS id,
    COALESCE(o.name, 'Unknown org') || ' · ' || mj.source || ' job ' || mj.status AS title,
    COALESCE(NULLIF(mj.error, ''), 'Generation job requires attention') AS body,
    mj.created_at,
    'job_failure'::text AS category,
    CASE WHEN mj.status = 'failed' THEN 'high' ELSE 'medium' END AS severity,
    '/dashboard/generation'::text AS href
  FROM module_jobs mj
  LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
  WHERE (
      (mj.status = 'failed' AND mj.created_at >= NOW() - INTERVAL '7 days')
      OR (mj.status = 'running' AND mj.created_at < NOW() - INTERVAL '{STALLED_RUNNING_MINUTES} minutes')
      OR (mj.status = 'queued' AND mj.created_at < NOW() - INTERVAL '{STALLED_QUEUED_MINUTES} minutes')
    )

  UNION ALL

  SELECT
    ('integration:' || cc.id::text),
    o.name || ' · ' || cc.provider || ' sync issue',
    COALESCE(NULLIF(cc.last_sync_error, ''), 'Integration sync failed'),
    COALESCE(cc.last_sync_at, cc.updated_at),
    'integration',
    'high',
    '/dashboard/reliability'
  FROM crm_connections cc
  JOIN organizations o ON o.id = cc.organization_id
  WHERE cc.last_sync_error IS NOT NULL
    AND cc.last_sync_error <> ''

  UNION ALL

  SELECT
    ('support:' || sr.id::text),
    'Support request · ' || sr.subject,
    LEFT(COALESCE(sr.message, ''), 300),
    sr.created_at,
    'support',
    COALESCE(sr.priority, 'medium'),
    '/dashboard/support'
  FROM ops_support_requests sr
  WHERE sr.created_at >= NOW() - INTERVAL '7 days'
    AND NOT EXISTS (
      SELECT 1
      FROM ops_support_ticket_state st
      WHERE st.source_type = 'user_ticket'
        AND st.source_id = sr.id::text
        AND st.status IN ('resolved', 'closed')
    )

  UNION ALL

  SELECT
    ('email_failure:' || ed.id::text),
    COALESCE(o.name, 'Platform') || ' · email delivery failed',
    COALESCE(NULLIF(ed.error_message, ''), ed.subject),
    ed.created_at,
    'email_failure',
    'high',
    '/dashboard/support'
  FROM ops_email_deliveries ed
  LEFT JOIN organizations o ON o.id = ed.organization_id
  WHERE ed.status = 'failed'
    AND ed.created_at >= NOW() - INTERVAL '7 days'

  UNION ALL

  SELECT
    ('campaign_email:' || cm.id::text),
    COALESCE(o.name, 'Unknown org') || ' · campaign email issue',
    COALESCE(NULLIF(cm.error_message, ''), 'Campaign email delivery failed'),
    COALESCE(cm.sent_at, cm.created_at),
    'email_failure',
    'high',
    '/dashboard/support'
  FROM campaign_messages cm
  JOIN campaigns c ON c.id = cm.campaign_id
  JOIN profiles p ON p.id = c.user_id
  LEFT JOIN organizations o ON o.id = p.organization_id
  WHERE cm.channel = 'email'
    AND (
      cm.error_message IS NOT NULL
      OR cm.status IN ('failed', 'bounced', 'error')
    )
    AND COALESCE(cm.sent_at, cm.created_at) >= NOW() - INTERVAL '7 days'

  UNION ALL

  SELECT
    ('audit:' || al.id::text),
    'Audit alert · ' || al.action,
    al.action || ' was recorded in the operations audit log',
    al.created_at,
    'audit',
    CASE
      WHEN ({AUDIT_CATEGORY_SQL}) IN ('critical', 'impersonation') THEN 'urgent'
      ELSE 'medium'
    END,
    '/dashboard/reliability'
  FROM audit_logs al
  WHERE al.created_at >= NOW() - INTERVAL '7 days'
    AND (
      al.action ILIKE '%fail%'
      OR al.action ILIKE '%error%'
      OR al.action ILIKE '%archived%'
      OR al.action ILIKE '%credential%'
      OR al.action ILIKE '%retri%'
      OR al.action ILIKE '%impersonat%'
      OR al.action ILIKE '%export%'
      OR al.action ILIKE '%role%'
      OR al.action LIKE 'generation.%'
      OR (al.metadata->>'severity') IN ('error', 'critical')
    )

  UNION ALL

  SELECT
    ('in_app_report:' || fs.id::text),
    COALESCE(o.name, 'Unknown org') || ' · new form submission',
    COALESCE(f.name, 'Form') || ' received a new response',
    fs.created_at,
    'in_app_report',
    'medium',
    '/dashboard/support'
  FROM form_submissions fs
  JOIN forms f ON f.id = fs.form_id
  JOIN profiles p ON p.id = f.user_id
  LEFT JOIN organizations o ON o.id = p.organization_id
  WHERE fs.created_at >= NOW() - INTERVAL '24 hours'

  UNION ALL

  SELECT
    ('onboarding_review:' || o.id::text),
    o.name || ' · onboarding submitted',
    COALESCE(
      NULLIF(o.settings->'onboarding_admin_review'->>'admin_name', ''),
      'Client'
    ) || ' submitted onboarding documents for review.',
    COALESCE(
      (o.settings->'onboarding_admin_review'->>'submitted_at')::timestamptz,
      o.updated_at
    ),
    'onboarding_review',
    'medium',
    '/dashboard/clients?clientId=' || o.id::text || '&tab=onboarding'
  FROM organizations o
  WHERE COALESCE(o.settings->'onboarding_admin_review'->>'status', '') = 'pending'
    AND COALESCE((o.settings->>'archived')::boolean, false) = false
)
"""


async def ensure_schema(db: AsyncSession) -> None:
    await db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS public.ops_notification_reads (
              notification_id text NOT NULL,
              read_at timestamp with time zone NOT NULL DEFAULT now(),
              CONSTRAINT ops_notification_reads_pkey PRIMARY KEY (notification_id)
            )
            """
        )
    )


async def list_notifications(
    db: AsyncSession,
    *,
    limit: int = 100,
    status: str | None = None,
) -> Tuple[List[Dict[str, Any]], int, int]:
    params: Dict[str, Any] = {"limit": limit}
    status_filter = ""
    if status == "unread":
        status_filter = "WHERE read_status = 'unread'"
    elif status == "read":
        status_filter = "WHERE read_status = 'read'"

    result = await db.execute(
        text(
            f"""
            {NOTIFICATION_EVENTS_CTE},
            ranked AS (
              SELECT
                ne.id,
                ne.title,
                ne.body,
                ne.created_at,
                ne.category,
                ne.severity,
                ne.href,
                CASE WHEN nr.notification_id IS NOT NULL THEN 'read' ELSE 'unread' END AS read_status
              FROM notification_events ne
              LEFT JOIN ops_notification_reads nr ON nr.notification_id = ne.id
            )
            SELECT *
            FROM ranked
            {status_filter}
            ORDER BY created_at DESC
            LIMIT :limit
            """
        ),
        params,
    )
    rows = [dict(row) for row in result.mappings().all()]

    count_result = await db.execute(
        text(
            f"""
            {NOTIFICATION_EVENTS_CTE},
            ranked AS (
              SELECT
                ne.id,
                CASE WHEN nr.notification_id IS NOT NULL THEN 'read' ELSE 'unread' END AS read_status
              FROM notification_events ne
              LEFT JOIN ops_notification_reads nr ON nr.notification_id = ne.id
            )
            SELECT
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE read_status = 'unread')::int AS unread_count
            FROM ranked
            """
        )
    )
    counts = count_result.mappings().one()
    return rows, counts["total"], counts["unread_count"]


async def mark_notification_read(db: AsyncSession, notification_id: str) -> bool:
    result = await db.execute(
        text(
            """
            INSERT INTO ops_notification_reads (notification_id)
            VALUES (:notification_id)
            ON CONFLICT (notification_id) DO NOTHING
            RETURNING notification_id
            """
        ),
        {"notification_id": notification_id},
    )
    return result.fetchone() is not None or True


async def mark_all_notifications_read(db: AsyncSession) -> int:
    result = await db.execute(
        text(
            f"""
            {NOTIFICATION_EVENTS_CTE}
            INSERT INTO ops_notification_reads (notification_id)
            SELECT ne.id
            FROM notification_events ne
            LEFT JOIN ops_notification_reads nr ON nr.notification_id = ne.id
            WHERE nr.notification_id IS NULL
            ON CONFLICT (notification_id) DO NOTHING
            RETURNING notification_id
            """
        )
    )
    return len(result.fetchall())
