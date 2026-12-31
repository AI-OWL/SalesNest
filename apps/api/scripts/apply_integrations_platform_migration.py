#!/usr/bin/env python3
"""Apply integrations_platform.sql (catalog, integrations, MCP keys, audit, webhooks).

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_integrations_platform_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_integrations_platform_migration.py --apply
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

MIGRATION_SQL = BACKEND_ROOT / "migrations" / "integrations_platform.sql"


def table_exists(db, name: str) -> bool:
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema = 'public' AND table_name = :name LIMIT 1"
        ),
        {"name": name},
    ).first()
    return row is not None


def catalog_count(db) -> int:
    if not table_exists(db, "integration_catalog"):
        return 0
    return int(db.execute(text("SELECT COUNT(*) FROM integration_catalog")).scalar() or 0)


def oauth_state_ready(db) -> bool:
    if not table_exists(db, "integration_oauth_states"):
        return False
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema = 'public' AND table_name = 'integration_oauth_states' "
            "AND column_name = 'state_token' LIMIT 1"
        )
    ).first()
    return row is not None


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply integrations platform migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")

    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    sql = MIGRATION_SQL.read_text(encoding="utf-8")

    with get_db_session() as db:
        ready = (
            table_exists(db, "integrations")
            and table_exists(db, "integration_catalog")
            and table_exists(db, "integration_webhook_events")
            and table_exists(db, "mcp_api_keys")
            and oauth_state_ready(db)
            and catalog_count(db) >= 40
        )
        if ready and args.dry_run:
            print(
                f"Integrations platform already applied "
                f"(catalog={catalog_count(db)}). Re-run --apply to refresh seed/policies."
            )
            return 0

        if args.dry_run:
            missing = [
                name
                for name in (
                    "integration_catalog",
                    "integrations",
                    "integration_webhook_events",
                    "mcp_api_keys",
                )
                if not table_exists(db, name)
            ]
            print(
                "Integrations platform migration pending. "
                f"Missing tables: {missing or 'none'}; catalog={catalog_count(db)}. "
                "Run with --apply."
            )
            return 0

        print("Applying integrations_platform.sql …")
        raw = db.connection().connection
        cursor = raw.cursor()
        cursor.execute(sql)
        db.commit()
        print(f"Done. catalog={catalog_count(db)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
