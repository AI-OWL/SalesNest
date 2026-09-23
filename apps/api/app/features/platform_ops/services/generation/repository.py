from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

STALLED_RUNNING_MINUTES = 30
STALLED_QUEUED_MINUTES = 60


def _job_select() -> str:
    return f"""
        SELECT
          mj.id,
          mj.source,
          mj.status,
          mj.progress_pct,
          mj.ticks,
          mj.current_step,
          mj.error,
          mj.created_at,
          EXTRACT(EPOCH FROM (NOW() - mj.created_at))::int AS duration_seconds,
          NULLIF(mj.body->>'organization_id', '')::uuid AS organization_id,
          o.name AS organization_name,
          NULLIF(mj.body->>'module_id', '')::uuid AS module_id,
          hm.title AS module_title,
          (
            (mj.status = 'running' AND mj.created_at < NOW() - INTERVAL '{STALLED_RUNNING_MINUTES} minutes')
            OR (mj.status = 'queued' AND mj.created_at < NOW() - INTERVAL '{STALLED_QUEUED_MINUTES} minutes')
          ) AS is_stalled
        FROM module_jobs mj
        LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
        LEFT JOIN hatch_modules hm ON hm.id::text = mj.body->>'module_id'
    """


async def list_jobs(
    db: AsyncSession,
    *,
    page: int,
    limit: int,
    status: Optional[str] = None,
    source: Optional[str] = None,
    organization_id: Optional[str] = None,
    inbox_only: bool = False,
    search: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    offset = (page - 1) * limit
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if status:
        conditions.append("mj.status = :status")
        params["status"] = status
    if source:
        conditions.append("mj.source = :source")
        params["source"] = source
    if organization_id:
        conditions.append("mj.body->>'organization_id' = :organization_id")
        params["organization_id"] = organization_id
    if inbox_only:
        conditions.append(
            f"""(
              mj.status = 'failed'
              OR (mj.status = 'running' AND mj.created_at < NOW() - INTERVAL '{STALLED_RUNNING_MINUTES} minutes')
              OR (mj.status = 'queued' AND mj.created_at < NOW() - INTERVAL '{STALLED_QUEUED_MINUTES} minutes')
            )"""
        )
    if search:
        conditions.append(
            """(
              mj.id ILIKE :search
              OR o.name ILIKE :search
              OR hm.title ILIKE :search
              OR mj.error ILIKE :search
            )"""
        )
        params["search"] = f"%{search.strip()}%"

    where_clause = " AND ".join(conditions)

    count_result = await db.execute(
        text(
            f"""
            SELECT COUNT(*)::int
            FROM module_jobs mj
            LEFT JOIN organizations o ON o.id::text = mj.body->>'organization_id'
            LEFT JOIN hatch_modules hm ON hm.id::text = mj.body->>'module_id'
            WHERE {where_clause}
            """
        ),
        params,
    )
    total = count_result.scalar_one()

    result = await db.execute(
        text(
            f"""
            {_job_select()}
            WHERE {where_clause}
            ORDER BY
              CASE mj.status
                WHEN 'failed' THEN 0
                WHEN 'running' THEN 1
                WHEN 'queued' THEN 2
                ELSE 3
              END,
              mj.created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    return [dict(row) for row in result.mappings().all()], total


async def get_job(db: AsyncSession, job_id: str) -> Optional[Dict[str, Any]]:
    result = await db.execute(
        text(f"{_job_select()} WHERE mj.id = :job_id LIMIT 1"),
        {"job_id": job_id},
    )
    row = result.mappings().first()
    return dict(row) if row else None


async def get_telemetry(db: AsyncSession) -> Dict[str, Any]:
    result = await db.execute(
        text(
            f"""
            SELECT
              COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_count,
              COUNT(*) FILTER (WHERE status = 'running')::int AS running_count,
              COUNT(*) FILTER (WHERE status = 'complete')::int AS completed_count,
              COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
              COUNT(*) FILTER (
                WHERE (status = 'running' AND created_at < NOW() - INTERVAL '{STALLED_RUNNING_MINUTES} minutes')
                   OR (status = 'queued' AND created_at < NOW() - INTERVAL '{STALLED_QUEUED_MINUTES} minutes')
              )::int AS stalled_count,
              COUNT(*) FILTER (
                WHERE status = 'failed' AND created_at > NOW() - INTERVAL '24 hours'
              )::int AS dead_letter_24h,
              EXTRACT(EPOCH FROM (NOW() - MIN(created_at) FILTER (WHERE status = 'queued')))::int
                AS oldest_queued_seconds
            FROM module_jobs
            """
        )
    )
    row = result.mappings().one()
    return dict(row)


async def list_quality_issues(
    db: AsyncSession,
    *,
    limit: int = 50,
) -> List[Dict[str, Any]]:
    issues: List[Dict[str, Any]] = []

    failed_modules = await db.execute(
        text(
            """
            SELECT
              hm.id AS module_id,
              hm.title AS module_title,
              hm.updated_at AS detected_at,
              hc.id AS course_id,
              hc.title AS course_title,
              hc.organization_id,
              o.name AS organization_name
            FROM hatch_modules hm
            JOIN hatch_courses hc ON hc.id = hm.course_id
            JOIN organizations o ON o.id = hc.organization_id
            WHERE hm.status = 'failed'
            ORDER BY hm.updated_at DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    for row in failed_modules.mappings().all():
        issues.append(
            {
                "id": f"failed-module-{row['module_id']}",
                "issue_type": "failed_module",
                "severity": "high",
                **dict(row),
                "message": f"Module '{row['module_title']}' failed generation",
            }
        )

    failed_courses = await db.execute(
        text(
            """
            SELECT
              hc.id AS course_id,
              hc.title AS course_title,
              hc.updated_at AS detected_at,
              hc.organization_id,
              o.name AS organization_name
            FROM hatch_courses hc
            JOIN organizations o ON o.id = hc.organization_id
            WHERE hc.status = 'failed'
            ORDER BY hc.updated_at DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    for row in failed_courses.mappings().all():
        issues.append(
            {
                "id": f"failed-course-{row['course_id']}",
                "issue_type": "failed_course",
                "severity": "high",
                **dict(row),
                "module_id": None,
                "module_title": None,
                "message": f"Course '{row['course_title']}' failed generation",
            }
        )

    empty_modules = await db.execute(
        text(
            """
            SELECT
              hm.id AS module_id,
              hm.title AS module_title,
              hm.updated_at AS detected_at,
              hc.id AS course_id,
              hc.title AS course_title,
              hc.organization_id,
              o.name AS organization_name
            FROM hatch_modules hm
            JOIN hatch_courses hc ON hc.id = hm.course_id
            JOIN organizations o ON o.id = hc.organization_id
            LEFT JOIN hatch_module_content_blocks hmb ON hmb.module_id = hm.id
            WHERE hmb.id IS NULL
              AND (hm.block_flow IS NULL OR hm.block_flow = '[]'::jsonb OR hm.block_flow = '{}'::jsonb)
              AND hm.status IN ('published', 'draft')
            ORDER BY hm.updated_at DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    for row in empty_modules.mappings().all():
        issues.append(
            {
                "id": f"empty-module-{row['module_id']}",
                "issue_type": "no_content_blocks",
                "severity": "medium",
                **dict(row),
                "message": f"Module '{row['module_title']}' has no lesson content",
            }
        )

    courses_without_modules = await db.execute(
        text(
            """
            SELECT
              hc.id AS course_id,
              hc.title AS course_title,
              hc.updated_at AS detected_at,
              hc.organization_id,
              o.name AS organization_name
            FROM hatch_courses hc
            JOIN organizations o ON o.id = hc.organization_id
            LEFT JOIN hatch_modules hm ON hm.course_id = hc.id
            WHERE hm.id IS NULL
              AND hc.status IN ('published', 'draft')
            ORDER BY hc.updated_at DESC
            LIMIT :limit
            """
        ),
        {"limit": limit},
    )
    for row in courses_without_modules.mappings().all():
        issues.append(
            {
                "id": f"no-modules-{row['course_id']}",
                "issue_type": "course_without_modules",
                "severity": "medium",
                **dict(row),
                "module_id": None,
                "module_title": None,
                "message": f"Course '{row['course_title']}' has no modules",
            }
        )

    issues.sort(key=lambda item: item["detected_at"], reverse=True)
    return issues[:limit]


async def retry_job(db: AsyncSession, job_id: str) -> bool:
    result = await db.execute(
        text(
            """
            UPDATE module_jobs
            SET
              status = 'queued',
              progress_pct = 0,
              ticks = 0,
              current_step = 1,
              error = NULL
            WHERE id = :job_id AND status IN ('failed', 'running', 'queued')
            RETURNING id
            """
        ),
        {"job_id": job_id},
    )
    return result.fetchone() is not None


async def cancel_job(db: AsyncSession, job_id: str) -> bool:
    result = await db.execute(
        text(
            """
            UPDATE module_jobs
            SET
              status = 'failed',
              error = 'Cancelled by operations admin'
            WHERE id = :job_id AND status IN ('queued', 'running')
            RETURNING id
            """
        ),
        {"job_id": job_id},
    )
    return result.fetchone() is not None


async def regenerate_module(db: AsyncSession, module_id: str) -> Optional[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            UPDATE hatch_modules
            SET status = 'draft', updated_at = NOW()
            WHERE id = CAST(:module_id AS uuid)
            RETURNING id, title, course_id
            """
        ),
        {"module_id": module_id},
    )
    row = result.mappings().first()
    return dict(row) if row else None
