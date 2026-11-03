#!/usr/bin/env python3
"""Apply hatch_course_insights.sql (time events + enrollment target_finish_at).

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_hatch_course_insights_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_hatch_course_insights_migration.py --apply
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import text  # noqa: E402

from app.database import get_db_session  # noqa: E402

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "hatch_course_insights.sql"


def column_exists(db, table: str, column: str) -> bool:
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema = 'public' AND table_name = :table AND column_name = :column LIMIT 1"
        ),
        {"table": table, "column": column},
    ).first()
    return row is not None


def table_exists(db, name: str) -> bool:
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema = 'public' AND table_name = :name LIMIT 1"
        ),
        {"name": name},
    ).first()
    return row is not None


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply Course Insights migration")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    with get_db_session() as db:
        done = column_exists(db, "hatch_enrollments", "target_finish_at") and table_exists(
            db, "hatch_time_events"
        )
        if done:
            print("Course Insights migration is already applied.")
            return 0
        if args.dry_run:
            print("Course Insights migration is missing. Run with --apply.")
            return 0
        print("Applying hatch_course_insights.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
