from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

ORG_BASE_FILTER = "(o.settings->>'archived') IS DISTINCT FROM 'true'"

ENGAGEMENT_SELECT = """
WITH org_base AS (
  SELECT
    o.id,
    o.name,
    o.industry,
    o.team_size,
    o.hatch_enabled,
    o.workspace_watch_enabled,
    o.created_at AS org_created_at,
    COUNT(p.id)::int AS team_count
  FROM organizations o
  LEFT JOIN profiles p ON p.organization_id = o.id
  WHERE {where_clause}
  GROUP BY o.id
),
user_activity AS (
  SELECT
    p.organization_id,
    p.id AS user_id,
    p.role,
    GREATEST(
      COALESCE(ug.last_activity_at, p.updated_at, p.created_at),
      COALESCE(ts.last_session_at, p.created_at)
    ) AS last_active_at
  FROM profiles p
  LEFT JOIN user_gamification ug ON ug.user_id = p.id
  LEFT JOIN LATERAL (
    SELECT MAX(ts.started_at) AS last_session_at
    FROM training_sessions ts
    WHERE ts.user_id = p.id
  ) ts ON true
  WHERE p.organization_id IN (SELECT id FROM org_base)
),
org_activity AS (
  SELECT
    organization_id,
    COUNT(DISTINCT user_id) FILTER (
      WHERE last_active_at >= NOW() - INTERVAL '1 day'
    )::int AS dau,
    COUNT(DISTINCT user_id) FILTER (
      WHERE last_active_at >= NOW() - INTERVAL '7 days'
    )::int AS wau,
    COUNT(DISTINCT user_id) FILTER (
      WHERE last_active_at >= NOW() - INTERVAL '30 days'
    )::int AS mau,
    COUNT(DISTINCT user_id) FILTER (
      WHERE role = 'admin' AND last_active_at >= NOW() - INTERVAL '7 days'
    )::int AS admin_wau,
    COUNT(DISTINCT user_id) FILTER (
      WHERE role = 'salesrep' AND last_active_at >= NOW() - INTERVAL '7 days'
    )::int AS rep_wau,
    COUNT(DISTINCT user_id) FILTER (
      WHERE last_active_at >= NOW() - INTERVAL '14 days'
        AND last_active_at < NOW() - INTERVAL '7 days'
    )::int AS prev_wau
  FROM user_activity
  GROUP BY organization_id
),
learning AS (
  SELECT
    ob.id AS organization_id,
    COUNT(DISTINCT he.id)::int AS total_enrollments,
    COUNT(DISTINCT he.id) FILTER (
      WHERE he.status IN ('completed', 'graduated')
    )::int AS completed_enrollments,
    COUNT(hmp.id) FILTER (
      WHERE hmp.status NOT IN ('not_started')
    )::int AS modules_started,
    COUNT(hmp.id) FILTER (
      WHERE hmp.status IN ('completed', 'passed')
    )::int AS modules_completed,
    COUNT(hmp.id) FILTER (
      WHERE hmp.milestone_call_passed = true OR hmp.assessment_quiz_passed = true
    )::int AS modules_passed,
    COUNT(hmp.id) FILTER (
      WHERE hmp.milestone_call_attempts > 0 OR hmp.assessment_quiz_attempts > 0
    )::int AS modules_attempted,
    COALESCE(SUM(hmp.time_spent_seconds), 0)::int AS total_time_spent_seconds,
    (
      SELECT hm.title
      FROM hatch_module_progress hmp2
      JOIN hatch_modules hm ON hm.id = hmp2.module_id
      JOIN hatch_enrollments he2 ON he2.id = hmp2.enrollment_id
      WHERE he2.organization_id = ob.id
        AND hmp2.status IN ('in_progress', 'started')
      ORDER BY hmp2.updated_at DESC
      LIMIT 1
    ) AS drop_off_module,
    (
      SELECT COUNT(*)::int
      FROM training_sessions ts2
      JOIN profiles p3 ON p3.id = ts2.user_id
      WHERE p3.organization_id = ob.id
    ) AS training_sessions,
    (
      SELECT COUNT(*)::int
      FROM training_sessions ts2
      JOIN profiles p3 ON p3.id = ts2.user_id
      WHERE p3.organization_id = ob.id AND ts2.status = 'completed'
    ) AS training_completed,
    (
      SELECT MIN(ts2.started_at)
      FROM training_sessions ts2
      JOIN profiles p3 ON p3.id = ts2.user_id
      WHERE p3.organization_id = ob.id
    ) AS first_session_at
  FROM org_base ob
  LEFT JOIN hatch_enrollments he ON he.organization_id = ob.id
  LEFT JOIN hatch_module_progress hmp ON hmp.enrollment_id = he.id
  GROUP BY ob.id
),
onboarding AS (
  SELECT
    oo.organization_id,
    BOOL_OR(oo.completed) AS onboarding_completed,
    MIN(oo.created_at) AS onboarding_started_at,
    MAX(oo.completed_at) AS onboarding_completed_at
  FROM organization_onboarding oo
  WHERE oo.organization_id IN (SELECT id FROM org_base)
  GROUP BY oo.organization_id
)
SELECT
  ob.id AS organization_id,
  ob.name AS organization_name,
  ob.industry,
  ob.team_size,
  ob.team_count,
  ob.hatch_enabled,
  ob.org_created_at,
  ob.workspace_watch_enabled,
  COALESCE(oa.dau, 0) AS dau,
  COALESCE(oa.wau, 0) AS wau,
  COALESCE(oa.mau, 0) AS mau,
  COALESCE(oa.admin_wau, 0) AS admin_wau,
  COALESCE(oa.rep_wau, 0) AS rep_wau,
  COALESCE(oa.prev_wau, 0) AS prev_wau,
  (
    SELECT COUNT(*)::int
    FROM hatch_courses hc
    WHERE hc.organization_id = ob.id
      AND (hc.creation_source = 'library' OR hc.library_audience IS NOT NULL)
  ) AS library_usage_count,
  (
    SELECT COUNT(*)::int
    FROM training_sessions ts
    JOIN profiles p4 ON p4.id = ts.user_id
    LEFT JOIN session_scores ss ON ss.session_id = ts.id
    WHERE p4.organization_id = ob.id
      AND (ss.id IS NOT NULL OR ob.workspace_watch_enabled)
  ) AS analytics_sessions,
  (
    SELECT COUNT(*)::int
    FROM crm_connections cc
    WHERE cc.organization_id = ob.id
      AND COALESCE(cc.status, 'active') NOT IN ('disconnected', 'error')
  ) AS integration_count,
  (
    SELECT COUNT(*)::int
    FROM coach_conversations cc
    JOIN profiles p5 ON p5.id = cc.user_id
    WHERE p5.organization_id = ob.id
  ) AS coaching_sessions,
  COALESCE(l.total_enrollments, 0) AS total_enrollments,
  COALESCE(l.completed_enrollments, 0) AS completed_enrollments,
  COALESCE(l.modules_started, 0) AS modules_started,
  COALESCE(l.modules_completed, 0) AS modules_completed,
  COALESCE(l.modules_passed, 0) AS modules_passed,
  COALESCE(l.modules_attempted, 0) AS modules_attempted,
  COALESCE(l.total_time_spent_seconds, 0) AS total_time_spent_seconds,
  l.drop_off_module,
  COALESCE(l.training_sessions, 0) AS training_sessions,
  COALESCE(l.training_completed, 0) AS training_completed,
  l.first_session_at,
  onb.onboarding_completed,
  onb.onboarding_started_at,
  onb.onboarding_completed_at
FROM org_base ob
LEFT JOIN org_activity oa ON oa.organization_id = ob.id
LEFT JOIN learning l ON l.organization_id = ob.id
LEFT JOIN onboarding onb ON onb.organization_id = ob.id
ORDER BY ob.name ASC
"""


def _build_where(
    *,
    search: Optional[str] = None,
    industry: Optional[str] = None,
    org_id: Optional[str] = None,
) -> Tuple[str, Dict[str, Any]]:
    conditions = [ORG_BASE_FILTER]
    params: Dict[str, Any] = {}

    if org_id:
        conditions.append("o.id = CAST(:org_id AS uuid)")
        params["org_id"] = org_id
    if search:
        conditions.append("o.name ILIKE :search")
        params["search"] = f"%{search.strip()}%"
    if industry:
        conditions.append("o.industry ILIKE :industry")
        params["industry"] = f"%{industry.strip()}%"

    return " AND ".join(conditions), params


async def fetch_org_engagement_rows(
    db: AsyncSession,
    *,
    page: int,
    limit: int,
    search: Optional[str] = None,
    industry: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    where_clause, params = _build_where(search=search, industry=industry)

    count_result = await db.execute(
        text(f"SELECT COUNT(*)::int FROM organizations o WHERE {where_clause}"),
        params,
    )
    total = count_result.scalar_one()

    params["limit"] = limit
    params["offset"] = (page - 1) * limit

    result = await db.execute(
        text(f"{ENGAGEMENT_SELECT.format(where_clause=where_clause)} LIMIT :limit OFFSET :offset"),
        params,
    )
    return [dict(row) for row in result.mappings().all()], total


async def fetch_org_engagement_by_id(db: AsyncSession, org_id: str) -> Optional[Dict[str, Any]]:
    where_clause, params = _build_where(org_id=org_id)
    result = await db.execute(
        text(ENGAGEMENT_SELECT.format(where_clause=where_clause)),
        params,
    )
    row = result.mappings().first()
    return dict(row) if row else None
