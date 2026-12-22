#!/usr/bin/env python3
"""Apply sql/seed_adaptive_review.sql.

Usage (from apps/api):

  PYTHONPATH=. python scripts/seed_adaptive_review.py --dry-run
  PYTHONPATH=. python scripts/seed_adaptive_review.py --apply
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

SEED_SQL = BACKEND_ROOT / "sql" / "seed_adaptive_review.sql"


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
    parser = argparse.ArgumentParser(description="Seed adaptive review demo content")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")
    if not SEED_SQL.is_file():
        print(f"Missing seed file: {SEED_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        if not table_exists(db, "ar_knowledge_items"):
            print(
                "ar_knowledge_items missing — apply adaptive_review migration first",
                file=sys.stderr,
            )
            return 1
        if args.dry_run:
            org = db.execute(
                text("SELECT id FROM organizations ORDER BY created_at NULLS LAST LIMIT 1")
            ).first()
            print("Seed ready." if org else "No organization — seed will fail until one exists.")
            return 0 if org else 1
        print("Applying seed_adaptive_review.sql …")
        db.execute(text(SEED_SQL.read_text(encoding="utf-8")))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
