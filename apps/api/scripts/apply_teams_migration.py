#!/usr/bin/env python3
"""Apply teams.sql (teams, members, assignments, app_notifications, idempotency).

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_teams_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_teams_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "teams.sql"
REQUIRED_TABLES = (
    "teams",
    "team_members",
    "team_assignments",
    "team_assignment_completions",
    "team_events",
    "app_notifications",
    "idempotency_keys",
)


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
    parser = argparse.ArgumentParser(description="Apply the Teams migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        done = all(table_exists(db, name) for name in REQUIRED_TABLES)
        if done:
            print("Teams migration is already applied — nothing to do.")
            return 0
        if args.dry_run:
            missing = [n for n in REQUIRED_TABLES if not table_exists(db, n)]
            print(f"Teams migration is missing tables: {', '.join(missing)}. Run with --apply.")
            return 0
        print("Applying teams.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
