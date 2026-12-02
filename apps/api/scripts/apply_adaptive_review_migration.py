#!/usr/bin/env python3
"""Apply adaptive_review.sql (spaced-review tables, RLS, helpers).

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_adaptive_review_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_adaptive_review_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "adaptive_review.sql"
MARKER_TABLE = "ar_knowledge_items"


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
    parser = argparse.ArgumentParser(description="Apply adaptive_review migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run idempotent migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")
    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        present = table_exists(db, MARKER_TABLE)
        if args.dry_run:
            if present:
                print(f"{MARKER_TABLE} exists. SQL is idempotent if you re-apply.")
            else:
                print(f"{MARKER_TABLE} is missing. Run with --apply on a local database.")
            deps = ["organizations", "profiles", "hatch_courses", "hatch_modules"]
            for dep in deps:
                print(f"  dep {dep}: {'ok' if table_exists(db, dep) else 'MISSING'}")
            return 0
        missing = [
            d
            for d in ("organizations", "profiles", "hatch_courses", "hatch_modules")
            if not table_exists(db, d)
        ]
        if missing:
            print(f"Missing dependency tables: {', '.join(missing)}", file=sys.stderr)
            return 1
        print("Applying adaptive_review.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
