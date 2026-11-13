#!/usr/bin/env python3
"""Apply course_engine_phase1.sql (additive columns and checks).

Does not run course_engine_phase1_raise_thresholds.sql.

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_course_engine_phase1_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_course_engine_phase1_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "course_engine_phase1.sql"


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
    parser = argparse.ArgumentParser(description="Apply the course engine Phase 1 migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run additive migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")
    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        present = table_exists(db, "course_engine_settings")
        if args.dry_run:
            if present:
                print("course_engine_settings exists. SQL is idempotent if you re-apply.")
            else:
                print("course_engine_settings is missing. Run with --apply on a local database.")
            print("Threshold rewrite is a separate file and is not applied here.")
            return 0
        print("Applying course_engine_phase1.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done. Stored pass thresholds were not rewritten.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
