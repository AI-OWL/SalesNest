#!/usr/bin/env python3
"""Apply analytics_hub_indexes.sql. Optional: analytics works without it.

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_analytics_hub_indexes.py --dry-run
  PYTHONPATH=. python scripts/apply_analytics_hub_indexes.py --apply
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import text  # noqa: E402

from app.database import get_db_session  # noqa: E402

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "analytics_hub_indexes.sql"


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply the analytics index migration")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    mode.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()

    sql = MIGRATION_SQL.read_text(encoding="utf-8")
    wanted = re.findall(r"IF NOT EXISTS (\w+)", sql)
    with get_db_session() as db:
        have = {
            r[0]
            for r in db.execute(
                text("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'")
            )
        }
        missing = [i for i in wanted if i not in have]
        if not missing:
            print("Analytics indexes are already applied. Nothing to do.")
            return 0
        print("Missing indexes:\n  " + "\n  ".join(missing))
        if args.dry_run:
            print("Run with --apply to add them.")
            return 0
        db.execute(text("SET LOCAL lock_timeout = '5s'"))
        db.execute(text(sql))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
