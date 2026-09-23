from __future__ import annotations

import json
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

STALLED_RUNNING_MINUTES = 30
STALLED_QUEUED_MINUTES = 60

TICKET_SOURCES_CTE = f"""
WITH ticket_sources AS (
  SELECT
    'user_ticket'::text AS source_type,
    sr.id::text AS source_id,
    sr.subject,
    sr.message AS description,
    sr.created_at,
    sr.organization_id,
    o.name AS organization_name,
    sr.user_id,
    sr.reporter_email AS user_email,
    sr.id::text AS correlation_id,
    'in_app'::text AS channel,
    sr.priority AS default_priority
  FROM ops_support_requests sr
  LEFT JOIN organizations o ON o.id = sr.organization_id

  UNION ALL

  SELECT
    'job_failure'::text AS source_type,
    mj.id::text AS source_id,
    COALESCE(o.name, 'Unknown org') || ' · ' || mj.source || ' job failed' AS subject,
    COALESCE(NULLIF(mj.error, ''), 'Generation job failed or stalled') AS description,
    mj.created_at,
    NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null')::uuid AS organization_id,
    o.name AS organization_name,
    NULL::uuid AS user_id,
    NULL::text AS user_email,
    mj.id AS correlation_id,
    'automation'::text AS channel,
    CASE
      WHEN mj.status = 'failed' THEN 'high'
      ELSE 'medium'
    END AS default_priority
  FROM module_jobs mj
  LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
  WHERE mj.status = 'failed'
     OR (mj.status = 'running' AND mj.created_at < NOW() - INTERVAL '{STALLED_RUNNING_MINUTES} minutes')
     OR (mj.status = 'queued' AND mj.created_at < NOW() - INTERVAL '{STALLED_QUEUED_MINUTES} minutes')

  UNION ALL

  SELECT
    'email_failure'::text,
    cm.id::text,
    COALESCE(c.name, 'Campaign') || ' · email delivery issue',
    COALESCE(NULLIF(cm.error_message, ''), 'Email delivery failed — status: ' || COALESCE(cm.status, 'unknown')),
    COALESCE(cm.sent_at, cm.created_at),
    p.organization_id,
    o.name,
    p.id,
    p.email,
    cm.provider_id,
    'email'::text,
    'high'::text
  FROM campaign_messages cm
  JOIN campaigns c ON c.id = cm.campaign_id
  JOIN profiles p ON p.id = c.user_id
  LEFT JOIN organizations o ON o.id = p.organization_id
  WHERE cm.channel = 'email'
    AND (
      cm.error_message IS NOT NULL
      OR cm.status IN ('failed', 'bounced', 'error')
    )

  UNION ALL

  SELECT
    'in_app_report'::text,
    fs.id::text,
    COALESCE(f.name, 'Form') || ' · new submission',
    LEFT(COALESCE(fs.data::text, '{{}}'), 500),
    fs.created_at,
    p.organization_id,
    o.name,
    p.id,
    COALESCE(fs.data->>'email', p.email),
    fs.id::text,
    'in_app'::text,
    'medium'::text
  FROM form_submissions fs
  JOIN forms f ON f.id = fs.form_id
  JOIN profiles p ON p.id = f.user_id
  LEFT JOIN organizations o ON o.id = p.organization_id
  WHERE fs.created_at >= NOW() - INTERVAL '90 days'

  UNION ALL

  SELECT
    'audit_alert'::text,
    al.id::text,
    al.action,
    LEFT(COALESCE(al.details::text, al.metadata::text, ''), 500),
    al.created_at,
    NULL::uuid,
    NULL::text,
    al.actor_profile_id,
    NULL::text,
    al.id::text,
    'audit'::text,
    CASE
      WHEN al.action ILIKE '%critical%' OR (al.metadata->>'severity') = 'critical' THEN 'urgent'
      ELSE 'medium'
    END
  FROM audit_logs al
  WHERE al.created_at >= NOW() - INTERVAL '90 days'
    AND (
      al.action ILIKE '%fail%'
      OR al.action ILIKE '%error%'
      OR (al.metadata->>'severity') IN ('error', 'critical')
    )
)
"""

TICKET_SELECT_WITH_STATE = """
SELECT
  ts.source_type,
  ts.source_id,
  ts.source_type || ':' || ts.source_id AS ticket_id,
  ts.subject,
  ts.description,
  ts.channel,
  ts.created_at,
  ts.organization_id,
  ts.organization_name,
  ts.user_id,
  ts.user_email,
  ts.correlation_id,
  ts.default_priority,
  COALESCE(st.status, 'open') AS status,
  COALESCE(st.priority, ts.default_priority) AS priority,
  st.owner_profile_id,
  COALESCE(NULLIF(op.full_name, ''), op.email) AS owner_name,
  st.sla_due_at,
  st.first_response_at,
  st.resolved_at,
  st.notes,
  st.updated_at
FROM ticket_sources ts
LEFT JOIN ops_support_ticket_state st
  ON st.source_type = ts.source_type AND st.source_id = ts.source_id
LEFT JOIN profiles op ON op.id = st.owner_profile_id
"""

TICKET_SELECT_FALLBACK = """
SELECT
  ts.source_type,
  ts.source_id,
  ts.source_type || ':' || ts.source_id AS ticket_id,
  ts.subject,
  ts.description,
  ts.channel,
  ts.created_at,
  ts.organization_id,
  ts.organization_name,
  ts.user_id,
  ts.user_email,
  ts.correlation_id,
  ts.default_priority,
  'open'::text AS status,
  ts.default_priority AS priority,
  NULL::uuid AS owner_profile_id,
  NULL::text AS owner_name,
  NULL::timestamptz AS sla_due_at,
  NULL::timestamptz AS first_response_at,
  NULL::timestamptz AS resolved_at,
  NULL::text AS notes,
  NULL::timestamptz AS updated_at
FROM ticket_sources ts
"""


async def _ticket_select_sql(db: AsyncSession) -> str:
    if await _ops_tables_exist(db):
        return TICKET_SELECT_WITH_STATE
    return TICKET_SELECT_FALLBACK


async def _ops_tables_exist(db: AsyncSession) -> bool:
    result = await db.execute(
        text(
            """
            SELECT EXISTS (
              SELECT 1 FROM information_schema.tables
              WHERE table_schema = 'public' AND table_name = 'ops_support_ticket_state'
            )
            """
        )
    )
    return bool(result.scalar_one())


async def list_tickets(
    db: AsyncSession,
    *,
    page: int,
    limit: int,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    channel: Optional[str] = None,
    source_type: Optional[str] = None,
    sla_breached_only: bool = False,
    unassigned_only: bool = False,
    search: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    offset = (page - 1) * limit
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if status:
        if await _ops_tables_exist(db):
            conditions.append("COALESCE(st.status, 'open') = :status")
        else:
            conditions.append("'open' = :status")
        params["status"] = status
    if priority:
        if await _ops_tables_exist(db):
            conditions.append("COALESCE(st.priority, ts.default_priority) = :priority")
        else:
            conditions.append("ts.default_priority = :priority")
        params["priority"] = priority
    if channel:
        conditions.append("ts.channel = :channel")
        params["channel"] = channel
    if source_type:
        conditions.append("ts.source_type = :source_type")
        params["source_type"] = source_type
    if unassigned_only and await _ops_tables_exist(db):
        conditions.append("st.owner_profile_id IS NULL")
    if search:
        conditions.append(
            """(
              ts.subject ILIKE :search
              OR ts.description ILIKE :search
              OR ts.organization_name ILIKE :search
              OR ts.user_email ILIKE :search
              OR ts.correlation_id ILIKE :search
            )"""
        )
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)
    ticket_select = await _ticket_select_sql(db)
    base = f"{TICKET_SOURCES_CTE} {ticket_select} WHERE {where_clause}"

    count_result = await db.execute(
        text(f"SELECT COUNT(*)::int FROM ({base}) tickets"),
        params,
    )
    total = count_result.scalar_one()

    result = await db.execute(
        text(
            f"""
            {base}
            ORDER BY ts.created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    rows = [dict(row) for row in result.mappings()]

    if sla_breached_only:
        from app.features.platform_ops.services.support import metrics

        rows = [row for row in rows if metrics.is_sla_breached(row)]
        total = len(rows)
        rows = rows[offset : offset + limit]

    return rows, total


async def create_support_request(
    db: AsyncSession,
    *,
    subject: str,
    message: str,
    reporter_email: str,
    reporter_name: Optional[str],
    organization_id: Optional[str],
    user_id: Optional[str],
    priority: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            INSERT INTO ops_support_requests (
              subject, message, reporter_email, reporter_name,
              organization_id, user_id, priority, metadata
            )
            VALUES (
              :subject, :message, :reporter_email, :reporter_name,
              :organization_id, :user_id, :priority, CAST(:metadata AS jsonb)
            )
            RETURNING
              id::text AS source_id,
              'user_ticket'::text AS source_type
            """
        ),
        {
            "subject": subject,
            "message": message,
            "reporter_email": reporter_email,
            "reporter_name": reporter_name,
            "organization_id": organization_id,
            "user_id": user_id,
            "priority": priority,
            "metadata": json.dumps(metadata or {}),
        },
    )
    await db.commit()
    row = result.mappings().first()
    return dict(row)


async def fetch_ticket_by_id(
    db: AsyncSession,
    source_type: str,
    source_id: str,
) -> Optional[Dict[str, Any]]:
    ticket_select = await _ticket_select_sql(db)
    result = await db.execute(
        text(
            f"""
            {TICKET_SOURCES_CTE}
            {ticket_select}
            WHERE ts.source_type = :source_type AND ts.source_id = :source_id
            LIMIT 1
            """
        ),
        {"source_type": source_type, "source_id": source_id},
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def upsert_ticket_state(
    db: AsyncSession,
    *,
    source_type: str,
    source_id: str,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    owner_profile_id: Optional[str] = None,
    notes: Optional[str] = None,
    first_response_at: Optional[Any] = None,
    resolved_at: Optional[Any] = None,
) -> None:
    if not await _ops_tables_exist(db):
        return

    await db.execute(
        text(
            """
            INSERT INTO ops_support_ticket_state (
              source_type, source_id, status, priority, owner_profile_id,
              notes, first_response_at, resolved_at, updated_at
            )
            VALUES (
              :source_type, :source_id,
              COALESCE(:status, 'open'),
              COALESCE(:priority, 'medium'),
              :owner_profile_id,
              :notes,
              :first_response_at,
              :resolved_at,
              NOW()
            )
            ON CONFLICT (source_type, source_id) DO UPDATE SET
              status = COALESCE(EXCLUDED.status, ops_support_ticket_state.status),
              priority = COALESCE(EXCLUDED.priority, ops_support_ticket_state.priority),
              owner_profile_id = COALESCE(
                EXCLUDED.owner_profile_id, ops_support_ticket_state.owner_profile_id
              ),
              notes = COALESCE(EXCLUDED.notes, ops_support_ticket_state.notes),
              first_response_at = COALESCE(
                EXCLUDED.first_response_at, ops_support_ticket_state.first_response_at
              ),
              resolved_at = COALESCE(
                EXCLUDED.resolved_at, ops_support_ticket_state.resolved_at
              ),
              updated_at = NOW()
            """
        ),
        {
            "source_type": source_type,
            "source_id": source_id,
            "status": status,
            "priority": priority,
            "owner_profile_id": owner_profile_id,
            "notes": notes,
            "first_response_at": first_response_at,
            "resolved_at": resolved_at,
        },
    )
    await db.commit()


async def insert_ops_email_delivery(
    db: AsyncSession,
    *,
    to_email: str,
    subject: str,
    status: str,
    provider_id: Optional[str] = None,
    error_message: Optional[str] = None,
    organization_id: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Optional[str]:
    if not await _ops_tables_exist(db):
        return None

    result = await db.execute(
        text(
            """
            INSERT INTO ops_email_deliveries (
              to_email, subject, status, provider_id, error_message,
              organization_id, metadata, failed_at
            )
            VALUES (
              :to_email, :subject, :status, :provider_id, :error_message,
              :organization_id, CAST(:metadata AS jsonb),
              CASE WHEN :status = 'failed' THEN NOW() ELSE NULL END
            )
            RETURNING id::text
            """
        ),
        {
            "to_email": to_email,
            "subject": subject,
            "status": status,
            "provider_id": provider_id,
            "error_message": error_message,
            "organization_id": organization_id,
            "metadata": json.dumps(metadata or {}),
        },
    )
    await db.commit()
    return result.scalar_one_or_none()


async def fetch_recent_jobs_for_org(
    db: AsyncSession,
    organization_id: str,
    *,
    limit: int = 10,
) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              mj.id,
              mj.source,
              mj.status,
              mj.error,
              mj.created_at
            FROM module_jobs mj
            WHERE mj.body->>'organization_id' = :organization_id
            ORDER BY mj.created_at DESC
            LIMIT :limit
            """
        ),
        {"organization_id": organization_id, "limit": limit},
    )
    return [dict(row) for row in result.mappings()]


async def fetch_recent_errors_for_org(
    db: AsyncSession,
    organization_id: str,
    *,
    limit: int = 5,
) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              mj.id,
              mj.source,
              mj.status,
              mj.error,
              mj.created_at
            FROM module_jobs mj
            WHERE mj.body->>'organization_id' = :organization_id
              AND mj.status = 'failed'
            ORDER BY mj.created_at DESC
            LIMIT :limit
            """
        ),
        {"organization_id": organization_id, "limit": limit},
    )
    return [dict(row) for row in result.mappings()]


async def list_email_templates(db: AsyncSession) -> List[Dict[str, Any]]:
    if not await _ops_tables_exist(db):
        return []

    result = await db.execute(
        text(
            """
            SELECT
              id, name, slug, category, subject, body_html, body_text,
              variables, is_active, created_at, updated_at
            FROM ops_email_templates
            ORDER BY category, name
            """
        )
    )
    return [dict(row) for row in result.mappings()]


async def fetch_email_template_by_slug(db: AsyncSession, slug: str) -> Optional[Dict[str, Any]]:
    if not await _ops_tables_exist(db):
        return None

    result = await db.execute(
        text(
            """
            SELECT
              id, name, slug, category, subject, body_html, body_text,
              variables, is_active, created_at, updated_at
            FROM ops_email_templates
            WHERE slug = :slug
            LIMIT 1
            """
        ),
        {"slug": slug},
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def fetch_email_template(db: AsyncSession, template_id: str) -> Optional[Dict[str, Any]]:
    if not await _ops_tables_exist(db):
        return None

    result = await db.execute(
        text(
            """
            SELECT
              id, name, slug, category, subject, body_html, body_text,
              variables, is_active, created_at, updated_at
            FROM ops_email_templates
            WHERE id = :id
            """
        ),
        {"id": template_id},
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def create_email_template(
    db: AsyncSession,
    *,
    name: str,
    slug: str,
    category: str,
    subject: str,
    body_html: str,
    body_text: Optional[str],
    variables: List[str],
    is_active: bool,
) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            INSERT INTO ops_email_templates (
              name, slug, category, subject, body_html, body_text, variables, is_active
            )
            VALUES (
              :name, :slug, :category, :subject, :body_html, :body_text,
              CAST(:variables AS jsonb), :is_active
            )
            RETURNING
              id, name, slug, category, subject, body_html, body_text,
              variables, is_active, created_at, updated_at
            """
        ),
        {
            "name": name,
            "slug": slug,
            "category": category,
            "subject": subject,
            "body_html": body_html,
            "body_text": body_text,
            "variables": json.dumps(variables),
            "is_active": is_active,
        },
    )
    await db.commit()
    row = result.mappings().first()
    return dict(row)


async def update_email_template(
    db: AsyncSession,
    template_id: str,
    fields: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    if not fields:
        return await fetch_email_template(db, template_id)

    set_parts = []
    params: Dict[str, Any] = {"id": template_id}
    for key, value in fields.items():
        if key == "variables":
            set_parts.append("variables = CAST(:variables AS jsonb)")
            params["variables"] = json.dumps(value)
        else:
            set_parts.append(f"{key} = :{key}")
            params[key] = value
    set_parts.append("updated_at = NOW()")

    result = await db.execute(
        text(
            f"""
            UPDATE ops_email_templates
            SET {", ".join(set_parts)}
            WHERE id = :id
            RETURNING
              id, name, slug, category, subject, body_html, body_text,
              variables, is_active, created_at, updated_at
            """
        ),
        params,
    )
    await db.commit()
    row = result.mappings().first()
    return dict(row) if row else None


async def delete_email_template(db: AsyncSession, template_id: str) -> bool:
    result = await db.execute(
        text("DELETE FROM ops_email_templates WHERE id = :id RETURNING id"),
        {"id": template_id},
    )
    await db.commit()
    return result.scalar_one_or_none() is not None


async def list_email_deliveries(
    db: AsyncSession,
    *,
    page: int,
    limit: int,
    status: Optional[str] = None,
    search: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    offset = (page - 1) * limit
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if status:
        conditions.append("computed_status = :status")
        params["status"] = status
    if search:
        conditions.append(
            """(
              to_email ILIKE :search
              OR subject ILIKE :search
              OR organization_name ILIKE :search
            )"""
        )
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    union_sql = """
    SELECT
      cm.id::text AS id,
      'campaign'::text AS source,
      NULL::uuid AS template_id,
      NULL::text AS template_name,
      COALESCE(ct.email, 'unknown') AS to_email,
      COALESCE(cs.subject, c.name) AS subject,
      CASE
        WHEN cm.error_message IS NOT NULL OR cm.status IN ('failed', 'bounced', 'error') THEN 'failed'
        WHEN cm.opened_at IS NOT NULL THEN 'opened'
        WHEN cm.clicked_at IS NOT NULL THEN 'clicked'
        WHEN cm.status = 'sent' OR cm.sent_at IS NOT NULL THEN 'sent'
        ELSE COALESCE(cm.status, 'pending')
      END AS computed_status,
      p.organization_id,
      o.name AS organization_name,
      cm.provider_id,
      cm.opened_at,
      CASE WHEN cm.status = 'bounced' THEN cm.sent_at ELSE NULL END AS bounced_at,
      CASE WHEN cm.error_message IS NOT NULL THEN cm.sent_at ELSE NULL END AS failed_at,
      cm.error_message,
      COALESCE(cm.sent_at, cm.created_at) AS created_at
    FROM campaign_messages cm
    JOIN campaigns c ON c.id = cm.campaign_id
    LEFT JOIN campaign_steps cs ON cs.id = cm.step_id
    JOIN contacts ct ON ct.id = cm.contact_id
    JOIN profiles p ON p.id = c.user_id
    LEFT JOIN organizations o ON o.id = p.organization_id
    WHERE cm.channel = 'email'
    """

    ops_union = ""
    if await _ops_tables_exist(db):
        ops_union = """
        UNION ALL
        SELECT
          od.id::text,
          'ops'::text,
          od.template_id,
          et.name,
          od.to_email,
          od.subject,
          od.status,
          od.organization_id,
          o.name,
          od.provider_id,
          od.opened_at,
          od.bounced_at,
          od.failed_at,
          od.error_message,
          od.created_at
        FROM ops_email_deliveries od
        LEFT JOIN ops_email_templates et ON et.id = od.template_id
        LEFT JOIN organizations o ON o.id = od.organization_id
        """

    base = f"""
    WITH deliveries AS (
      {union_sql}
      {ops_union}
    )
    SELECT * FROM deliveries
    WHERE {where_clause}
    """

    count_result = await db.execute(
        text(f"SELECT COUNT(*)::int FROM ({base}) counted"),
        params,
    )
    total = count_result.scalar_one()

    result = await db.execute(
        text(
            f"""
            {base}
            ORDER BY created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    return [dict(row) for row in result.mappings()], total


async def fetch_overview_ticket_rows(db: AsyncSession) -> List[Dict[str, Any]]:
    ticket_select = await _ticket_select_sql(db)
    result = await db.execute(
        text(
            f"""
            {TICKET_SOURCES_CTE}
            {ticket_select}
            """
        )
    )
    return [dict(row) for row in result.mappings()]
