#!/usr/bin/env python3
"""Apply call_capture.sql (call_capture_connections, call_capture_oauth_states,
captured_calls, captured_call_transcripts, unified_sessions).

Without it, every /api/call-capture/* route that touches these tables fails with:
  relation "..." does not exist

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_call_capture_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_call_capture_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "call_capture.sql"

TABLES = (
    "call_capture_connections",
    "call_capture_oauth_states",
    "captured_calls",
    "captured_call_transcripts",
    "unified_sessions",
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
    parser = argparse.ArgumentParser(description="Apply the Call Capture migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        done = all(table_exists(db, name) for name in TABLES)
        if done:
            print("Call Capture migration is already applied — nothing to do.")
            return 0
        if args.dry_run:
            missing = [name for name in TABLES if not table_exists(db, name)]
            print(f"Call Capture migration is missing (tables not found: {', '.join(missing)}).")
            print("Run with --apply to add it.")
            return 0
        print("Applying call_capture.sql …")
        db.execute(text(MIGRATION_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
