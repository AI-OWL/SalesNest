from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

ORG_FILTER = "(o.settings->>'archived') IS DISTINCT FROM 'true'"

USAGE_ROWS_SQL = """
WITH org_plans AS (
  SELECT
    o.id,
    o.name,
    o.industry,
    COALESCE((
      SELECT s.plan_type
      FROM subscriptions s
      JOIN profiles p ON p.id = s.user_id
      WHERE p.organization_id = o.id AND p.role = 'admin'
      ORDER BY s.created_at DESC NULLS LAST
      LIMIT 1
    ), 'free') AS plan_type
  FROM organizations o
  WHERE {org_where}
),
usage_rows AS (
  SELECT
    hc.organization_id,
    CASE
      WHEN hcc.conversation_type = 'creation' THEN 'sales_ramp'
      ELSE 'course_conversation'
    END AS workflow,
    hcc.created_at::date AS usage_date,
    COUNT(*)::int AS event_count,
    SUM(jsonb_array_length(COALESCE(hcc.messages, '[]'::jsonb)) * 150)::int AS measured_tokens,
    0::int AS fixed_cost_cents
  FROM hatch_course_conversations hcc
  JOIN hatch_courses hc ON hc.id = hcc.course_id
  GROUP BY hc.organization_id, workflow, hcc.created_at::date

  UNION ALL

  SELECT
    NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null')::uuid,
    CASE mj.source
      WHEN 'dna' THEN 'dna_enrich'
      WHEN 'wizard' THEN 'sales_ramp'
      ELSE 'module_generation'
    END,
    mj.created_at::date,
    COUNT(*)::int,
    SUM(
      COALESCE((mj.body->>'input_tokens')::int, 0)
      + COALESCE((mj.body->>'output_tokens')::int, 0)
      + COALESCE((mj.body->'usage'->>'total_tokens')::int, 0)
    )::int,
    0::int
  FROM module_jobs mj
  WHERE NULLIF(NULLIF(mj.body->>'organization_id', ''), 'null') IS NOT NULL
  GROUP BY 1, 2, mj.created_at::date

  UNION ALL

  SELECT
    cd.organization_id,
    'dna_enrich',
    cd.dna_built_at::date,
    COUNT(*)::int,
    0,
    0
  FROM company_dna cd
  WHERE cd.dna_built_at IS NOT NULL
  GROUP BY cd.organization_id, cd.dna_built_at::date

  UNION ALL

  SELECT
    p.organization_id,
    'session_analysis',
    src.generated_at::date,
    COUNT(*)::int,
    0,
    0
  FROM session_report_cards src
  JOIN training_sessions ts ON ts.id = src.session_id
  JOIN profiles p ON p.id = ts.user_id
  GROUP BY p.organization_id, src.generated_at::date

  UNION ALL

  SELECT
    p.organization_id,
    'lead_research',
    sr.created_at::date,
    COUNT(*)::int,
    0,
    SUM(COALESCE(sr.total_cost_cents, 0))::int
  FROM scouting_reports sr
  JOIN leads l ON l.id = sr.lead_id
  JOIN profiles p ON p.id = l.user_id
  GROUP BY p.organization_id, sr.created_at::date

  UNION ALL

  SELECT
    p.organization_id,
    'telephony',
    COALESCE(dn.purchased_at, dn.purchased_at)::date,
    COUNT(*)::int,
    0,
    SUM(COALESCE(dn.monthly_cost_cents, 100))::int
  FROM dialer_numbers dn
  JOIN profiles p ON p.id = dn.user_id
  GROUP BY p.organization_id, COALESCE(dn.purchased_at, dn.purchased_at)::date

  UNION ALL

  SELECT
    p.organization_id,
    'coaching',
    cc.created_at::date,
    COUNT(*)::int,
    SUM(jsonb_array_length(COALESCE(cc.messages, '[]'::jsonb)) * 200)::int,
    0
  FROM coach_conversations cc
  JOIN profiles p ON p.id = cc.user_id
  GROUP BY p.organization_id, cc.created_at::date
)
SELECT
  op.id AS organization_id,
  op.name AS organization_name,
  op.industry,
  op.plan_type,
  ur.workflow,
  ur.usage_date,
  ur.event_count,
  ur.measured_tokens,
  ur.fixed_cost_cents
FROM usage_rows ur
JOIN org_plans op ON op.id = ur.organization_id
WHERE ur.organization_id IS NOT NULL
  {extra_where}
ORDER BY op.name ASC, ur.usage_date DESC
"""


async def fetch_usage_rows(
    db: AsyncSession,
    *,
    organization_id: Optional[str] = None,
    days: Optional[int] = None,
) -> List[Dict[str, Any]]:
    org_where = ORG_FILTER
    extra_where = ""
    params: Dict[str, Any] = {}

    if organization_id:
        extra_where += " AND ur.organization_id = CAST(:org_id AS uuid)"
        params["org_id"] = organization_id
    if days:
        extra_where += " AND ur.usage_date >= (CURRENT_DATE - CAST(:days AS int))"
        params["days"] = days

    result = await db.execute(
        text(USAGE_ROWS_SQL.format(org_where=org_where, extra_where=extra_where)),
        params,
    )
    return [dict(row) for row in result.mappings().all()]


async def fetch_org_directory(
    db: AsyncSession,
    *,
    page: int,
    limit: int,
    search: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    offset = (page - 1) * limit
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    conditions = [ORG_FILTER]

    if search:
        conditions.append("o.name ILIKE :search")
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_result = await db.execute(
        text(f"SELECT COUNT(*)::int FROM organizations o WHERE {where_clause}"),
        params,
    )
    total = count_result.scalar_one()

    result = await db.execute(
        text(
            f"""
            SELECT
              o.id AS organization_id,
              o.name AS organization_name,
              o.industry,
              COALESCE((
                SELECT s.plan_type
                FROM subscriptions s
                JOIN profiles p ON p.id = s.user_id
                WHERE p.organization_id = o.id AND p.role = 'admin'
                ORDER BY s.created_at DESC NULLS LAST
                LIMIT 1
              ), 'free') AS plan_type
            FROM organizations o
            WHERE {where_clause}
            ORDER BY o.name ASC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    return [dict(row) for row in result.mappings().all()], total


async def fetch_org_meta(db: AsyncSession, org_id: str) -> Optional[Dict[str, Any]]:
    result = await db.execute(
        text(
            f"""
            SELECT
              o.id AS organization_id,
              o.name AS organization_name,
              o.industry,
              COALESCE((
                SELECT s.plan_type
                FROM subscriptions s
                JOIN profiles p ON p.id = s.user_id
                WHERE p.organization_id = o.id AND p.role = 'admin'
                ORDER BY s.created_at DESC NULLS LAST
                LIMIT 1
              ), 'free') AS plan_type
            FROM organizations o
            WHERE o.id = CAST(:org_id AS uuid) AND {ORG_FILTER}
            """
        ),
        {"org_id": org_id},
    )
    row = result.mappings().first()
    return dict(row) if row else None
