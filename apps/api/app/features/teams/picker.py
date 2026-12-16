"""Server-side rep picker: set-based metrics, filter, sort, paginate."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from .constants import HATCH_MODULE_DENOMINATOR, PICKER_PAGE_MAX, PICKER_SELECT_ALL_CAP
from .schemas import PickerRepRow, PickerResolveResponse, RepPickerFilters

# metadata.scenario_id is sometimes a slug (e.g. auto_walk_in_first_time), not a UUID.
_METADATA_SCENARIO_UUID = """(
    CASE
        WHEN (ts.metadata->>'scenario_id')
            ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        THEN (ts.metadata->>'scenario_id')::uuid
        ELSE NULL
    END
)"""

_SORT_COLUMNS = {
    "name": "full_name",
    "account_joined_at": "account_joined_at",
    "hatch_enrolled_at": "hatch_enrolled_at",
    "practice_hours": "practice_hours",
    "modules_completed": "modules_completed",
    "scenarios_practiced": "scenarios_practiced",
    "overall_pct": "overall_pct",
}

_METRICS_CTE = f"""
WITH practice_agg AS (
    SELECT
        ts.user_id,
        ROUND((SUM(COALESCE(ts.duration_seconds, 0))::numeric / 3600.0), 1) AS practice_hours,
        COUNT(DISTINCT COALESCE(
            {_METADATA_SCENARIO_UUID},
            ts.open_house_scenario_id,
            ts.persona_id
        )) FILTER (
            WHERE COALESCE(
                {_METADATA_SCENARIO_UUID},
                ts.open_house_scenario_id,
                ts.persona_id
            ) IS NOT NULL
        ) AS scenarios_practiced,
        MAX(ts.completed_at) AS last_practice_at
    FROM training_sessions ts
    WHERE ts.status = 'completed'
    GROUP BY ts.user_id
),
score_agg AS (
    SELECT user_id, ROUND(AVG(overall_score)::numeric, 1) AS overall_pct
    FROM (
        SELECT ts.user_id, src.overall_score::float AS overall_score
        FROM training_sessions ts
        JOIN session_report_cards src ON src.session_id = ts.id
        WHERE ts.status = 'completed'
          AND src.overall_score IS NOT NULL
          AND COALESCE(ts.metadata->>'evaluation_status', 'gradeable') NOT IN
              ('incomplete', 'evaluation_unavailable')
          AND COALESCE((ts.metadata->>'overall_score_suppressed')::boolean, false) IS NOT TRUE
        UNION ALL
        SELECT ts.user_id, ss.overall_score::float AS overall_score
        FROM training_sessions ts
        JOIN session_scores ss ON ss.session_id = ts.id
        WHERE ts.status = 'completed'
          AND ss.overall_score IS NOT NULL
          AND COALESCE(ts.metadata->>'evaluation_status', 'gradeable') NOT IN
              ('incomplete', 'evaluation_unavailable')
          AND COALESCE((ts.metadata->>'overall_score_suppressed')::boolean, false) IS NOT TRUE
          AND NOT EXISTS (
              SELECT 1 FROM session_report_cards rc
              WHERE rc.session_id = ts.id AND rc.overall_score IS NOT NULL
          )
    ) scored
    GROUP BY user_id
),
module_agg AS (
    SELECT
        he.user_id,
        COUNT(*) FILTER (WHERE hmp.status = 'completed')::int AS modules_completed,
        MIN(he.enrolled_at) AS hatch_enrolled_at
    FROM hatch_enrollments he
    LEFT JOIN hatch_module_progress hmp ON hmp.enrollment_id = he.id
    GROUP BY he.user_id
),
rep_base AS (
    SELECT
        p.id AS user_id,
        p.full_name,
        p.email,
        p.role,
        p.created_at AS account_joined_at,
        ma.hatch_enrolled_at,
        pa.practice_hours,
        COALESCE(ma.modules_completed, 0)::int AS modules_completed,
        pa.scenarios_practiced,
        sa.overall_pct,
        pa.last_practice_at
    FROM profiles p
    LEFT JOIN practice_agg pa ON pa.user_id = p.id
    LEFT JOIN score_agg sa ON sa.user_id = p.id
    LEFT JOIN module_agg ma ON ma.user_id = p.id
    WHERE p.organization_id = :org_id
      AND (
        lower(trim(replace(replace(replace(COALESCE(p.role, ''), ' ', ''), '-', ''), '_', '')))
            IN ('salesrep', 'rep', 'learner')
        OR lower(trim(COALESCE(p.role, ''))) = 'sales rep'
      )
)
"""


def _filter_clauses(filters: Optional[RepPickerFilters]) -> tuple[str, dict]:
    clauses: list[str] = []
    params: dict = {}
    if not filters:
        return "", params

    if filters.search:
        clauses.append("(full_name ILIKE :search OR email ILIKE :search)")
        params["search"] = f"%{filters.search.strip()}%"

    if filters.account_joined_from:
        clauses.append("account_joined_at >= :account_joined_from")
        params["account_joined_from"] = filters.account_joined_from
    if filters.account_joined_to:
        clauses.append("account_joined_at <= :account_joined_to")
        params["account_joined_to"] = filters.account_joined_to
    if filters.hatch_enrolled_from:
        clauses.append("hatch_enrolled_at >= :hatch_enrolled_from")
        params["hatch_enrolled_from"] = filters.hatch_enrolled_from
    if filters.hatch_enrolled_to:
        clauses.append("hatch_enrolled_at <= :hatch_enrolled_to")
        params["hatch_enrolled_to"] = filters.hatch_enrolled_to

    if filters.practice_hours_min is not None:
        clauses.append("COALESCE(practice_hours, -1) >= :practice_hours_min")
        params["practice_hours_min"] = filters.practice_hours_min
    if filters.practice_hours_max is not None:
        clauses.append("COALESCE(practice_hours, 1e9) <= :practice_hours_max")
        params["practice_hours_max"] = filters.practice_hours_max

    if filters.modules_completed_min is not None:
        clauses.append("modules_completed >= :modules_completed_min")
        params["modules_completed_min"] = filters.modules_completed_min
    if filters.modules_completed_max is not None:
        clauses.append("modules_completed <= :modules_completed_max")
        params["modules_completed_max"] = filters.modules_completed_max

    if filters.scenarios_practiced_min is not None:
        clauses.append("COALESCE(scenarios_practiced, -1) >= :scenarios_practiced_min")
        params["scenarios_practiced_min"] = filters.scenarios_practiced_min
    if filters.scenarios_practiced_max is not None:
        clauses.append("COALESCE(scenarios_practiced, 1e9) <= :scenarios_practiced_max")
        params["scenarios_practiced_max"] = filters.scenarios_practiced_max

    if filters.overall_pct_min is not None:
        clauses.append("COALESCE(overall_pct, -1) >= :overall_pct_min")
        params["overall_pct_min"] = filters.overall_pct_min
    if filters.overall_pct_max is not None:
        clauses.append("COALESCE(overall_pct, 1e9) <= :overall_pct_max")
        params["overall_pct_max"] = filters.overall_pct_max

    if not clauses:
        return "", params
    return " AND " + " AND ".join(clauses), params


def list_reps(
    db: Session,
    org_id: UUID,
    filters: Optional[RepPickerFilters],
    *,
    sort: str = "name",
    sort_dir: str = "asc",
    page: int = 1,
    page_size: int = 25,
) -> tuple[list[PickerRepRow], int]:
    page = max(1, page)
    page_size = min(max(1, page_size), PICKER_PAGE_MAX)
    sort_col = _SORT_COLUMNS.get(sort, "full_name")
    direction = "DESC" if sort_dir.lower() == "desc" else "ASC"
    where_extra, params = _filter_clauses(filters)
    params = {**params, "org_id": org_id, "limit": page_size, "offset": (page - 1) * page_size}

    count_sql = text(
        f"""
        {_METRICS_CTE}
        SELECT COUNT(*) FROM rep_base WHERE TRUE {where_extra}
        """
    )
    total = int(db.execute(count_sql, params).scalar() or 0)

    # NULLS LAST so unknown metrics don't sort as zero.
    nulls = "NULLS LAST"
    list_sql = text(
        f"""
        {_METRICS_CTE}
        SELECT * FROM rep_base
        WHERE TRUE {where_extra}
        ORDER BY {sort_col} {direction} {nulls}, user_id ASC
        LIMIT :limit OFFSET :offset
        """
    )
    rows = db.execute(list_sql, params).mappings().all()
    items = [
        PickerRepRow(
            user_id=r["user_id"],
            full_name=r["full_name"],
            email=r["email"],
            role=r["role"] or "salesrep",
            account_joined_at=r["account_joined_at"],
            hatch_enrolled_at=r["hatch_enrolled_at"],
            practice_hours=float(r["practice_hours"]) if r["practice_hours"] is not None else None,
            modules_completed=int(r["modules_completed"] or 0),
            modules_total=HATCH_MODULE_DENOMINATOR,
            scenarios_practiced=(
                int(r["scenarios_practiced"]) if r["scenarios_practiced"] is not None else None
            ),
            overall_pct=float(r["overall_pct"]) if r["overall_pct"] is not None else None,
        )
        for r in rows
    ]
    return items, total


def resolve_filter(
    db: Session, org_id: UUID, filters: Optional[RepPickerFilters]
) -> PickerResolveResponse:
    where_extra, params = _filter_clauses(filters)
    params = {**params, "org_id": org_id, "cap": PICKER_SELECT_ALL_CAP}
    sql = text(
        f"""
        {_METRICS_CTE}
        SELECT user_id FROM rep_base
        WHERE TRUE {where_extra}
        ORDER BY full_name ASC NULLS LAST, user_id ASC
        LIMIT :cap
        """
    )
    ids = [row[0] for row in db.execute(sql, params).all()]

    count_sql = text(
        f"""
        {_METRICS_CTE}
        SELECT COUNT(*) FROM rep_base WHERE TRUE {where_extra}
        """
    )
    count = int(db.execute(count_sql, {**params, "org_id": org_id}).scalar() or 0)
    return PickerResolveResponse(
        count=count,
        user_ids=ids,
        capped=count > PICKER_SELECT_ALL_CAP,
        cap=PICKER_SELECT_ALL_CAP,
    )


def load_metric_rows_for_users(db: Session, org_id: UUID, user_ids: list[UUID]) -> list[dict]:
    """Used by suggestions — same CTE, filtered to explicit ids."""
    if not user_ids:
        return []
    sql = text(
        f"""
        {_METRICS_CTE}
        SELECT * FROM rep_base
        WHERE user_id = ANY(:user_ids)
        """
    )
    return list(db.execute(sql, {"org_id": org_id, "user_ids": user_ids}).mappings().all())
