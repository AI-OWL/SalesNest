#!/usr/bin/env python3
"""Apply analytics_v2_foundation.sql (hire_date, org timezone, rollup tables).

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_analytics_v2_foundation_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_analytics_v2_foundation_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "analytics_v2_foundation.sql"


def column_exists(db, table: str, column: str) -> bool:
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema = 'public' AND table_name = :table "
            "AND column_name = :column LIMIT 1"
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


def migration_applied(db) -> bool:
    return (
        column_exists(db, "profiles", "hire_date")
        and column_exists(db, "organizations", "timezone")
        and table_exists(db, "analytics_rep_daily")
        and table_exists(db, "analytics_voice_session")
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply analytics v2 foundation migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        if migration_applied(db):
            print("Analytics v2 foundation migration is already applied — nothing to do.")
            return 0
        if args.dry_run:
            print("Analytics v2 foundation migration is missing. Run with --apply to add it.")
            print(
                f"  hire_date={column_exists(db, 'profiles', 'hire_date')} "
                f"timezone={column_exists(db, 'organizations', 'timezone')} "
                f"rep_daily={table_exists(db, 'analytics_rep_daily')} "
                f"voice={table_exists(db, 'analytics_voice_session')}"
            )
            return 0
        print("Applying analytics_v2_foundation.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
