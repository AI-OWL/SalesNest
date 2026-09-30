from __future__ import annotations

import time
from typing import Any, Dict, List, Optional, Tuple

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

DEFAULT_FEATURE_FLAGS: List[Dict[str, str]] = [
    {
        "flag_key": "module_generation",
        "label": "Module generation",
        "description": "AI module content generation jobs",
    },
    {
        "flag_key": "dna_enrich",
        "label": "DNA enrichment",
        "description": "Company Information build and enrichment pipeline",
    },
    {
        "flag_key": "sales_ramp",
        "label": "Sales ramp",
        "description": "Sales ramp wizard and creation workflows",
    },
    {
        "flag_key": "crm_sync",
        "label": "CRM sync",
        "description": "CRM and workspace integration sync jobs",
    },
    {
        "flag_key": "email_deliveries",
        "label": "Email deliveries",
        "description": "Transactional and campaign email sending",
    },
    {
        "flag_key": "lead_research",
        "label": "Lead research",
        "description": "Scouting and lead research automation",
    },
    {
        "flag_key": "session_analysis",
        "label": "Session analysis",
        "description": "Training session report generation",
    },
]


async def ensure_schema(db: AsyncSession) -> None:
    await db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS public.ops_feature_flags (
              id uuid NOT NULL DEFAULT gen_random_uuid(),
              flag_key text NOT NULL,
              scope text NOT NULL DEFAULT 'global'::text
                CHECK (scope = ANY (ARRAY['global'::text, 'organization'::text])),
              organization_id uuid,
              enabled boolean NOT NULL DEFAULT true,
              label text NOT NULL,
              description text,
              updated_by_profile_id uuid,
              created_at timestamp with time zone NOT NULL DEFAULT now(),
              updated_at timestamp with time zone NOT NULL DEFAULT now(),
              CONSTRAINT ops_feature_flags_pkey PRIMARY KEY (id),
              CONSTRAINT ops_feature_flags_organization_id_fkey
                FOREIGN KEY (organization_id) REFERENCES public.organizations(id),
              CONSTRAINT ops_feature_flags_updated_by_profile_id_fkey
                FOREIGN KEY (updated_by_profile_id) REFERENCES public.profiles(id)
            )
            """
        )
    )
    await db.execute(
        text(
            """
            CREATE UNIQUE INDEX IF NOT EXISTS ops_feature_flags_key_scope_org_idx
            ON public.ops_feature_flags (flag_key, scope, COALESCE(organization_id, '00000000-0000-0000-0000-000000000000'::uuid))
            """
        )
    )


async def measure_db_latency(db: AsyncSession) -> int:
    started = time.perf_counter()
    await db.execute(text("SELECT 1"))
    return max(int((time.perf_counter() - started) * 1000), 1)


async def get_queue_stats(db: AsyncSession) -> Dict[str, Any]:
    result = await db.execute(
        text(
            f"""
            SELECT
              COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_count,
              COUNT(*) FILTER (WHERE status = 'running')::int AS running_count,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
              COUNT(*) FILTER (
                WHERE status = 'failed' AND created_at > NOW() - INTERVAL '24 hours'
              )::int AS failed_24h,
              COUNT(*) FILTER (
                WHERE (status = 'running' AND created_at < NOW() - INTERVAL '{STALLED_RUNNING_MINUTES} minutes')
                   OR (status = 'queued' AND created_at < NOW() - INTERVAL '{STALLED_QUEUED_MINUTES} minutes')
              )::int AS stalled_count
            FROM module_jobs
            """
        )
    )
    return dict(result.mappings().one())


async def get_integration_stats(db: AsyncSession) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            SELECT
              COUNT(*)::int AS total_connections,
              COUNT(*) FILTER (WHERE status = 'active')::int AS active_count,
              COUNT(*) FILTER (
                WHERE last_sync_error IS NOT NULL AND last_sync_error <> ''
              )::int AS error_count,
              COUNT(*) FILTER (
                WHERE status IS DISTINCT FROM 'active'
              )::int AS inactive_count
            FROM crm_connections
            """
        )
    )
    return dict(result.mappings().one())


async def count_critical_audit_7d(db: AsyncSession) -> int:
    result = await db.execute(
        text(
            f"""
            SELECT COUNT(*)::int
            FROM audit_logs al
            WHERE al.created_at >= NOW() - INTERVAL '7 days'
              AND ({AUDIT_CATEGORY_SQL}) = 'critical'
            """
        )
    )
    return result.scalar_one()


async def list_error_routes(
    db: AsyncSession,
    *,
    organization_id: Optional[str] = None,
    limit: int = 50,
) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"limit": limit}
    org_filter = ""
    if organization_id:
        org_filter = "AND NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null')::uuid = CAST(:organization_id AS uuid)"
        params["organization_id"] = organization_id

    workflow_rows = await db.execute(
        text(
            f"""
            WITH failed_jobs AS (
              SELECT
                mj.source AS route_key,
                CASE mj.source
                  WHEN 'dna' THEN 'dna_enrich'
                  WHEN 'wizard' THEN 'sales_ramp'
                  ELSE COALESCE(NULLIF(mj.source, ''), 'module_generation')
                END AS route_label,
                'workflow'::text AS route_kind,
                NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null')::uuid AS organization_id,
                o.name AS organization_name,
                mj.error,
                mj.created_at
              FROM module_jobs mj
              LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
              WHERE mj.status = 'failed'
                AND mj.created_at >= NOW() - INTERVAL '7 days'
                {org_filter}
            ),
            grouped AS (
              SELECT
                route_key,
                route_label,
                route_kind,
                organization_id,
                organization_name,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS errors_24h,
                COUNT(*)::int AS errors_7d,
                MAX(created_at) AS last_error_at,
                (ARRAY_AGG(error ORDER BY created_at DESC))[1] AS last_error_message
              FROM failed_jobs
              GROUP BY route_key, route_label, route_kind, organization_id, organization_name
            )
            SELECT * FROM grouped
            ORDER BY errors_24h DESC, errors_7d DESC, last_error_at DESC
            LIMIT :limit
            """
        ),
        params,
    )
    routes = [dict(row) for row in workflow_rows.mappings().all()]

    integration_filter = ""
    if organization_id:
        integration_filter = "AND cc.organization_id = CAST(:organization_id AS uuid)"

    integration_rows = await db.execute(
        text(
            f"""
            SELECT
              cc.provider AS route_key,
              cc.provider AS route_label,
              'integration'::text AS route_kind,
              cc.organization_id,
              o.name AS organization_name,
              CASE WHEN cc.last_sync_at >= NOW() - INTERVAL '24 hours' THEN 1 ELSE 0 END AS errors_24h,
              CASE WHEN cc.last_sync_error IS NOT NULL AND cc.last_sync_error <> '' THEN 1 ELSE 0 END AS errors_7d,
              cc.updated_at AS last_error_at,
              cc.last_sync_error AS last_error_message
            FROM crm_connections cc
            JOIN organizations o ON o.id = cc.organization_id
            WHERE cc.last_sync_error IS NOT NULL
              AND cc.last_sync_error <> ''
              {integration_filter}
            ORDER BY cc.updated_at DESC
            LIMIT :limit
            """
        ),
        params,
    )
    for row in integration_rows.mappings().all():
        item = dict(row)
        if item["errors_7d"]:
            routes.append(item)

    email_filter = ""
    if organization_id:
        email_filter = "AND ed.organization_id = CAST(:organization_id AS uuid)"

    email_rows = await db.execute(
        text(
            f"""
            SELECT
              COALESCE(ed.subject, 'email_delivery') AS route_key,
              COALESCE(ed.subject, 'Email delivery') AS route_label,
              'email'::text AS route_kind,
              ed.organization_id,
              o.name AS organization_name,
              COUNT(*) FILTER (WHERE ed.created_at >= NOW() - INTERVAL '24 hours')::int AS errors_24h,
              COUNT(*)::int AS errors_7d,
              MAX(ed.created_at) AS last_error_at,
              (ARRAY_AGG(ed.error_message ORDER BY ed.created_at DESC))[1] AS last_error_message
            FROM ops_email_deliveries ed
            LEFT JOIN organizations o ON o.id = ed.organization_id
            WHERE ed.status = 'failed'
              AND ed.created_at >= NOW() - INTERVAL '7 days'
              {email_filter}
            GROUP BY route_key, route_label, route_kind, ed.organization_id, o.name
            ORDER BY errors_24h DESC, errors_7d DESC
            LIMIT :limit
            """
        ),
        params,
    )
    routes.extend(dict(row) for row in email_rows.mappings().all())

    routes.sort(
        key=lambda item: (
            item.get("errors_24h") or 0,
            item.get("errors_7d") or 0,
        ),
        reverse=True,
    )
    return routes[:limit]


async def get_route_trend(
    db: AsyncSession,
    *,
    route_key: str,
    route_kind: str,
    organization_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    if route_kind == "workflow":
        org_filter = ""
        params: Dict[str, Any] = {"route_key": route_key}
        if organization_id:
            org_filter = "AND NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null')::uuid = CAST(:organization_id AS uuid)"
            params["organization_id"] = organization_id
        result = await db.execute(
            text(
                f"""
                SELECT
                  mj.created_at::date::text AS bucket_date,
                  COUNT(*)::int AS error_count
                FROM module_jobs mj
                WHERE mj.status = 'failed'
                  AND mj.source = :route_key
                  AND mj.created_at >= NOW() - INTERVAL '7 days'
                  {org_filter}
                GROUP BY mj.created_at::date
                ORDER BY bucket_date ASC
                """
            ),
            params,
        )
        return [dict(row) for row in result.mappings().all()]

    if route_kind == "email":
        params = {"route_key": route_key}
        org_filter = ""
        if organization_id:
            org_filter = "AND ed.organization_id = CAST(:organization_id AS uuid)"
            params["organization_id"] = organization_id
        result = await db.execute(
            text(
                f"""
                SELECT
                  ed.created_at::date::text AS bucket_date,
                  COUNT(*)::int AS error_count
                FROM ops_email_deliveries ed
                WHERE ed.status = 'failed'
                  AND COALESCE(ed.subject, 'email_delivery') = :route_key
                  AND ed.created_at >= NOW() - INTERVAL '7 days'
                  {org_filter}
                GROUP BY ed.created_at::date
                ORDER BY bucket_date ASC
                """
            ),
            params,
        )
        return [dict(row) for row in result.mappings().all()]

    return []


async def search_traces(
    db: AsyncSession,
    *,
    search: str,
    limit: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    term = f"%{search.strip()}%"
    result = await db.execute(
        text(
            """
            WITH trace_hits AS (
              SELECT
                mj.id::text AS correlation_id,
                mj.created_at AS occurred_at,
                o.name AS organization_name,
                COALESCE(NULLIF(mj.error, ''), mj.source || ' job') AS preview
              FROM module_jobs mj
              LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
              WHERE mj.id ILIKE :term

              UNION ALL

              SELECT
                al.id::text,
                al.created_at,
                NULL::text,
                al.action
              FROM audit_logs al
              WHERE al.id::text ILIKE :term
                 OR al.metadata::text ILIKE :term
                 OR al.details::text ILIKE :term

              UNION ALL

              SELECT
                sr.id::text,
                sr.created_at,
                o.name,
                sr.subject
              FROM ops_support_requests sr
              LEFT JOIN organizations o ON o.id = sr.organization_id
              WHERE sr.id::text ILIKE :term

              UNION ALL

              SELECT
                COALESCE(ed.metadata->>'correlation_id', ed.id::text),
                ed.created_at,
                o.name,
                ed.subject
              FROM ops_email_deliveries ed
              LEFT JOIN organizations o ON o.id = ed.organization_id
              WHERE ed.id::text ILIKE :term
                 OR ed.provider_id ILIKE :term
                 OR ed.metadata::text ILIKE :term
            ),
            grouped AS (
              SELECT
                correlation_id,
                MIN(occurred_at) AS first_seen_at,
                MAX(occurred_at) AS last_seen_at,
                COUNT(*)::int AS event_count,
                (ARRAY_AGG(organization_name ORDER BY occurred_at DESC))[1] AS organization_name,
                (ARRAY_AGG(preview ORDER BY occurred_at DESC))[1] AS preview
              FROM trace_hits
              GROUP BY correlation_id
            )
            SELECT *
            FROM grouped
            ORDER BY last_seen_at DESC
            LIMIT :limit
            """
        ),
        {"term": term, "limit": limit},
    )
    items = [dict(row) for row in result.mappings().all()]

    count_result = await db.execute(
        text(
            """
            WITH trace_hits AS (
              SELECT mj.id::text AS correlation_id FROM module_jobs mj WHERE mj.id ILIKE :term
              UNION ALL
              SELECT al.id::text FROM audit_logs al
              WHERE al.id::text ILIKE :term OR al.metadata::text ILIKE :term OR al.details::text ILIKE :term
              UNION ALL
              SELECT sr.id::text FROM ops_support_requests sr WHERE sr.id::text ILIKE :term
              UNION ALL
              SELECT COALESCE(ed.metadata->>'correlation_id', ed.id::text)
              FROM ops_email_deliveries ed
              WHERE ed.id::text ILIKE :term OR ed.provider_id ILIKE :term OR ed.metadata::text ILIKE :term
            )
            SELECT COUNT(DISTINCT correlation_id)::int FROM trace_hits
            """
        ),
        {"term": term},
    )
    total = count_result.scalar_one()
    return items, total


async def get_trace_detail(db: AsyncSession, correlation_id: str) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT *
            FROM (
              SELECT
                'module_job'::text AS source,
                mj.id::text AS event_id,
                mj.source || ' job' AS title,
                mj.status,
                NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null')::uuid AS organization_id,
                o.name AS organization_name,
                mj.error AS message,
                mj.created_at AS occurred_at,
                jsonb_build_object(
                  'source', mj.source,
                  'progress_pct', mj.progress_pct,
                  'current_step', mj.current_step
                ) AS metadata
              FROM module_jobs mj
              LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
              WHERE mj.id = :correlation_id

              UNION ALL

              SELECT
                'audit_log'::text,
                al.id::text,
                al.action,
                NULL::text,
                al.target_id,
                NULL::text,
                LEFT(COALESCE(al.details::text, al.metadata::text, ''), 500),
                al.created_at,
                COALESCE(al.metadata, '{}'::jsonb)
              FROM audit_logs al
              WHERE al.id::text = :correlation_id
                 OR al.metadata->>'correlation_id' = :correlation_id
                 OR al.metadata->>'job_id' = :correlation_id

              UNION ALL

              SELECT
                'support_request'::text,
                sr.id::text,
                sr.subject,
                sr.status,
                sr.organization_id,
                o.name,
                sr.message,
                sr.created_at,
                jsonb_build_object('priority', sr.priority, 'reporter_email', sr.reporter_email)
              FROM ops_support_requests sr
              LEFT JOIN organizations o ON o.id = sr.organization_id
              WHERE sr.id::text = :correlation_id

              UNION ALL

              SELECT
                'email_delivery'::text,
                ed.id::text,
                ed.subject,
                ed.status,
                ed.organization_id,
                o.name,
                ed.error_message,
                ed.created_at,
                ed.metadata
              FROM ops_email_deliveries ed
              LEFT JOIN organizations o ON o.id = ed.organization_id
              WHERE ed.id::text = :correlation_id
                 OR ed.provider_id = :correlation_id
                 OR ed.metadata->>'correlation_id' = :correlation_id
                 OR ed.metadata->>'ticket_id' = :correlation_id

              UNION ALL

              SELECT
                'crm_connection'::text,
                cc.id::text,
                cc.provider || ' connection',
                cc.status,
                cc.organization_id,
                o.name,
                cc.last_sync_error,
                COALESCE(cc.last_sync_at, cc.updated_at),
                jsonb_build_object(
                  'last_sync_status', cc.last_sync_status,
                  'connection_kind', cc.connection_kind
                )
              FROM crm_connections cc
              JOIN organizations o ON o.id = cc.organization_id
              WHERE cc.id::text = :correlation_id
            ) events
            ORDER BY occurred_at ASC
            """
        ),
        {"correlation_id": correlation_id},
    )
    return [dict(row) for row in result.mappings().all()]


async def list_audit_logs(
    db: AsyncSession,
    *,
    page: int,
    limit: int,
    category: Optional[str] = None,
    search: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    offset = (page - 1) * limit
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if category:
        conditions.append(f"({AUDIT_CATEGORY_SQL}) = :category")
        params["category"] = category
    if search:
        conditions.append(
            """(
              al.action ILIKE :search
              OR al.metadata::text ILIKE :search
              OR al.details::text ILIKE :search
              OR COALESCE(ap.full_name, ap.email, '') ILIKE :search
            )"""
        )
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_result = await db.execute(
        text(
            f"""
            SELECT COUNT(*)::int
            FROM audit_logs al
            LEFT JOIN profiles ap ON ap.id = al.actor_profile_id
            WHERE {where_clause}
            """
        ),
        params,
    )
    total = count_result.scalar_one()

    result = await db.execute(
        text(
            f"""
            SELECT
              al.id,
              al.action,
              ({AUDIT_CATEGORY_SQL}) AS category,
              al.actor_profile_id,
              COALESCE(NULLIF(ap.full_name, ''), ap.email) AS actor_name,
              al.target_id,
              tp.organization_id,
              o.name AS organization_name,
              al.ip_address,
              COALESCE(al.metadata, '{{}}'::jsonb) AS metadata,
              COALESCE(al.details, '{{}}'::jsonb) AS details,
              al.created_at
            FROM audit_logs al
            LEFT JOIN profiles ap ON ap.id = al.actor_profile_id
            LEFT JOIN profiles tp ON tp.id = al.target_id
            LEFT JOIN organizations o ON o.id = tp.organization_id
            WHERE {where_clause}
            ORDER BY al.created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    return [dict(row) for row in result.mappings().all()], total


async def list_feature_flags(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              ff.id,
              ff.flag_key,
              ff.label,
              ff.description,
              ff.scope,
              ff.organization_id,
              o.name AS organization_name,
              ff.enabled,
              ff.updated_at
            FROM ops_feature_flags ff
            LEFT JOIN organizations o ON o.id = ff.organization_id
            ORDER BY ff.scope ASC, ff.label ASC
            """
        )
    )
    return [dict(row) for row in result.mappings().all()]


async def upsert_feature_flag(
    db: AsyncSession,
    *,
    flag_key: str,
    label: str,
    description: Optional[str],
    enabled: bool,
    organization_id: Optional[str] = None,
) -> Dict[str, Any]:
    scope = "organization" if organization_id else "global"
    existing = await db.execute(
        text(
            """
            SELECT id, flag_key, label, description, scope, organization_id, enabled, updated_at
            FROM ops_feature_flags
            WHERE flag_key = :flag_key
              AND scope = :scope
              AND organization_id IS NOT DISTINCT FROM CAST(:organization_id AS uuid)
            LIMIT 1
            """
        ),
        {
            "flag_key": flag_key,
            "scope": scope,
            "organization_id": organization_id,
        },
    )
    existing_row = existing.mappings().first()
    if existing_row:
        result = await db.execute(
            text(
                """
                UPDATE ops_feature_flags
                SET enabled = :enabled, label = :label, description = :description, updated_at = NOW()
                WHERE id = CAST(:id AS uuid)
                RETURNING id, flag_key, label, description, scope, organization_id, enabled, updated_at
                """
            ),
            {
                "id": str(existing_row["id"]),
                "enabled": enabled,
                "label": label,
                "description": description,
            },
        )
    else:
        result = await db.execute(
            text(
                """
                INSERT INTO ops_feature_flags (
                  flag_key, scope, organization_id, enabled, label, description, updated_at
                )
                VALUES (
                  :flag_key,
                  :scope,
                  CAST(:organization_id AS uuid),
                  :enabled,
                  :label,
                  :description,
                  NOW()
                )
                RETURNING id, flag_key, label, description, scope, organization_id, enabled, updated_at
                """
            ),
            {
                "flag_key": flag_key,
                "scope": scope,
                "organization_id": organization_id,
                "enabled": enabled,
                "label": label,
                "description": description,
            },
        )
    row = dict(result.mappings().one())
    if row.get("organization_id"):
        org_result = await db.execute(
            text("SELECT name FROM organizations WHERE id = CAST(:id AS uuid)"),
            {"id": str(row["organization_id"])},
        )
        org_row = org_result.mappings().first()
        if org_row:
            row["organization_name"] = org_row["name"]
    return row
