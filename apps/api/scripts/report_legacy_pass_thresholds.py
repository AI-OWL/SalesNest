#!/usr/bin/env python3
"""List stored pass thresholds below 0.8. Read-only. Does not update anything.

Usage (from apps/api):

  PYTHONPATH=. python scripts/report_legacy_pass_thresholds.py
"""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import text  # noqa: E402

from app.database import get_db_session  # noqa: E402

QUIZ_SQL = text(
    """
    SELECT o.id::text AS org_id,
           o.name AS org_name,
           c.id::text AS course_id,
           c.title AS course_title,
           m.id::text AS module_id,
           m.title AS module_title,
           'assessment_quiz_config.pass_threshold' AS field,
           (m.assessment_quiz_config->>'pass_threshold') AS current_value
    FROM hatch_modules m
    JOIN hatch_courses c ON c.id = m.course_id
    JOIN organizations o ON o.id = c.organization_id
    WHERE m.assessment_quiz_config ? 'pass_threshold'
      AND (m.assessment_quiz_config->>'pass_threshold')::numeric < 0.8
    ORDER BY o.name, c.title, m.order_index
    """
)

CALL_SQL = text(
    """
    SELECT o.id::text AS org_id,
           o.name AS org_name,
           c.id::text AS course_id,
           c.title AS course_title,
           m.id::text AS module_id,
           m.title AS module_title,
           'milestone_call_config.pass_threshold' AS field,
           (m.milestone_call_config->>'pass_threshold') AS current_value
    FROM hatch_modules m
    JOIN hatch_courses c ON c.id = m.course_id
    JOIN organizations o ON o.id = c.organization_id
    WHERE m.milestone_call_config ? 'pass_threshold'
      AND (m.milestone_call_config->>'pass_threshold')::numeric < 0.8
    ORDER BY o.name, c.title, m.order_index
    """
)

PASSING_SCORE_SQL = text(
    """
    SELECT o.id::text AS org_id,
           o.name AS org_name,
           c.id::text AS course_id,
           c.title AS course_title,
           m.id::text AS module_id,
           m.title AS module_title,
           'content.passingScore' AS field,
           (b.content->>'passingScore') AS current_value
    FROM hatch_module_content_blocks b
    JOIN hatch_modules m ON m.id = b.module_id
    JOIN hatch_courses c ON c.id = m.course_id
    JOIN organizations o ON o.id = c.organization_id
    WHERE b.content ? 'passingScore'
      AND (b.content->>'passingScore')::numeric < 80
    ORDER BY o.name, c.title, m.order_index
    """
)


def main() -> int:
    queries = (QUIZ_SQL, CALL_SQL, PASSING_SCORE_SQL)
    with get_db_session() as db:
        rows = []
        for query in queries:
            rows.extend(db.execute(query).mappings().all())
    if not rows:
        print("No stored thresholds below 0.8 (or passingScore below 80).")
        return 0
    print(f"{len(rows)} stored threshold(s) below the 80% floor:\n")
    print("org\tcourse\tmodule\tfield\tcurrent_value")
    for row in rows:
        print(
            f"{row['org_name']}\t{row['course_title']}\t{row['module_title']}\t"
            f"{row['field']}\t{row['current_value']}"
        )
    print(
        "\nNo rows were updated. Approve before applying course_engine_phase1_raise_thresholds.sql."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
