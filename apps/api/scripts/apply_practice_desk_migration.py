#!/usr/bin/env python3
"""Apply practice_desk.sql (listings.address_key, listing_facts.source_detail, desk tables).

Without it, any query on listings fails with: column "address_key" of relation "listings" does not exist.

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_practice_desk_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_practice_desk_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "practice_desk.sql"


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
    parser = argparse.ArgumentParser(description="Apply the Practice Desk migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        if not table_exists(db, "listings"):
            print("listings is missing. Apply migrations/open_house.sql first.", file=sys.stderr)
            return 1
        done = column_exists(db, "listings", "address_key") and table_exists(
            db, "practice_desk_sessions"
        )
        if done:
            print("Practice Desk migration is already applied — nothing to do.")
            return 0
        if args.dry_run:
            print("Practice Desk migration is missing. Run with --apply to add it.")
            return 0
        print("Applying practice_desk.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
