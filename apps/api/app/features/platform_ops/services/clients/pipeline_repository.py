from __future__ import annotations

from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def get_company_dna(db: AsyncSession, org_id: UUID) -> Optional[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              id,
              company_name,
              industry,
              company_size,
              company_one_pager,
              company_description,
              company_website,
              product_description,
              icp_description,
              sales_methodology,
              pricing_context,
              value_propositions,
              icp_profile,
              objections_profile,
              competitors_profile,
              source_files,
              health_scores,
              dna_built_at,
              created_at,
              updated_at
            FROM company_dna
            WHERE organization_id = :org_id
            LIMIT 1
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def get_hatch_config(db: AsyncSession, org_id: UUID) -> Optional[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              id,
              setup_completed,
              curriculum_generated,
              setup_checklist_progress,
              product_description,
              core_value_proposition,
              min_ai_calls,
              min_passing_score,
              created_at,
              updated_at
            FROM hatch_config
            WHERE organization_id = :org_id
            LIMIT 1
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def get_hatch_courses_summary(db: AsyncSession, org_id: UUID) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            SELECT
              COUNT(*)::int AS total_courses,
              COUNT(*) FILTER (WHERE status = 'published')::int AS published_courses,
              COUNT(*) FILTER (WHERE status = 'draft')::int AS draft_courses,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_courses,
              MAX(updated_at) AS last_updated
            FROM hatch_courses
            WHERE organization_id = :org_id
            """
        ),
        {"org_id": str(org_id)},
    )
    row = result.mappings().one()

    modules_result = await db.execute(
        text(
            """
            SELECT
              hm.status,
              COUNT(*)::int AS count
            FROM hatch_modules hm
            JOIN hatch_courses hc ON hc.id = hm.course_id
            WHERE hc.organization_id = :org_id
            GROUP BY hm.status
            """
        ),
        {"org_id": str(org_id)},
    )
    module_statuses = {r["status"]: r["count"] for r in modules_result.mappings().all()}

    return {
        **dict(row),
        "module_statuses": module_statuses,
    }


async def get_enrichment_summary(db: AsyncSession, org_id: UUID) -> Dict[str, Any]:
    leads_result = await db.execute(
        text(
            """
            SELECT
              enrichment_status,
              COUNT(*)::int AS count,
              MIN(created_at) AS oldest,
              MAX(updated_at) AS latest
            FROM leads
            WHERE organization_id = :org_id
            GROUP BY enrichment_status
            """
        ),
        {"org_id": str(org_id)},
    )
    leads_by_status = [dict(r) for r in leads_result.mappings().all()]

    contacts_result = await db.execute(
        text(
            """
            SELECT
              enrichment_status,
              COUNT(*)::int AS count
            FROM contacts c
            JOIN profiles p ON p.id = c.user_id
            WHERE p.organization_id = :org_id
            GROUP BY enrichment_status
            """
        ),
        {"org_id": str(org_id)},
    )
    contacts_by_status = [dict(r) for r in contacts_result.mappings().all()]

    jobs_result = await db.execute(
        text(
            """
            SELECT
              id,
              source,
              status,
              progress_pct,
              error,
              created_at,
              EXTRACT(EPOCH FROM (NOW() - created_at))::int AS duration_seconds
            FROM module_jobs
            WHERE body->>'organization_id' = :org_id
            ORDER BY created_at DESC
            LIMIT 10
            """
        ),
        {"org_id": str(org_id)},
    )
    recent_jobs = [dict(r) for r in jobs_result.mappings().all()]

    return {
        "leads_by_status": leads_by_status,
        "contacts_by_status": contacts_by_status,
        "recent_jobs": recent_jobs,
    }


async def get_onboarding_funnel_raw(db: AsyncSession, org_id: UUID) -> Dict[str, Any]:
    org_result = await db.execute(
        text(
            """
            SELECT
              o.created_at AS org_created_at,
              o.settings,
              o.hatch_enabled,
              (SELECT COUNT(*)::int FROM profiles p WHERE p.organization_id = o.id) AS team_count,
              (SELECT COUNT(*)::int FROM training_sessions ts
               JOIN profiles p ON p.id = ts.user_id
               WHERE p.organization_id = o.id) AS session_count,
              (SELECT BOOL_OR(p.onboarding_completed) FROM profiles p
               WHERE p.organization_id = o.id AND p.role = 'admin') AS admin_onboarding_done
            FROM organizations o
            WHERE o.id = :org_id
            """
        ),
        {"org_id": str(org_id)},
    )
    org_row = org_result.mappings().first()
    if not org_row:
        return {}

    return dict(org_row)


async def retry_failed_enrichment(db: AsyncSession, org_id: UUID) -> Dict[str, int]:
    counts: Dict[str, int] = {
        "module_jobs": 0,
        "leads": 0,
        "contacts": 0,
        "hatch_modules": 0,
        "hatch_courses": 0,
    }

    jobs_result = await db.execute(
        text(
            """
            UPDATE module_jobs
            SET
              status = 'queued',
              progress_pct = 0,
              ticks = 0,
              current_step = 1,
              error = NULL
            WHERE status = 'failed'
              AND body->>'organization_id' = :org_id
            RETURNING id
            """
        ),
        {"org_id": str(org_id)},
    )
    counts["module_jobs"] = len(jobs_result.fetchall())

    leads_result = await db.execute(
        text(
            """
            UPDATE leads
            SET enrichment_status = 'pending', updated_at = NOW()
            WHERE organization_id = :org_id
              AND enrichment_status = 'failed'
            RETURNING id
            """
        ),
        {"org_id": str(org_id)},
    )
    counts["leads"] = len(leads_result.fetchall())

    contacts_result = await db.execute(
        text(
            """
            UPDATE contacts c
            SET enrichment_status = 'not_started', updated_at = NOW()
            FROM profiles p
            WHERE c.user_id = p.id
              AND p.organization_id = :org_id
              AND c.enrichment_status = 'failed'
            RETURNING c.id
            """
        ),
        {"org_id": str(org_id)},
    )
    counts["contacts"] = len(contacts_result.fetchall())

    modules_result = await db.execute(
        text(
            """
            UPDATE hatch_modules hm
            SET status = 'draft', updated_at = NOW()
            FROM hatch_courses hc
            WHERE hm.course_id = hc.id
              AND hc.organization_id = :org_id
              AND hm.status = 'failed'
            RETURNING hm.id
            """
        ),
        {"org_id": str(org_id)},
    )
    counts["hatch_modules"] = len(modules_result.fetchall())

    courses_result = await db.execute(
        text(
            """
            UPDATE hatch_courses
            SET status = 'draft', updated_at = NOW()
            WHERE organization_id = :org_id
              AND status = 'failed'
            RETURNING id
            """
        ),
        {"org_id": str(org_id)},
    )
    counts["hatch_courses"] = len(courses_result.fetchall())

    return counts
