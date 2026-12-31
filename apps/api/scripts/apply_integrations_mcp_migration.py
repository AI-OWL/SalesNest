#!/usr/bin/env python3
"""Apply supabase/migrations/20261231010000_integrations_mcp.sql.
Without it, /api/integrations and /api/mcp answer 503.

Usage (from apps/api):

  PYTHONPATH=. python scripts/apply_integrations_mcp_migration.py --dry-run
  PYTHONPATH=. python scripts/apply_integrations_mcp_migration.py --apply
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

MIGRATION_SQL = (
    BACKEND_ROOT.parents[1] / "supabase" / "migrations" / "20261231010000_integrations_mcp.sql"
)
TABLES = (
    "integrations integration_webhook_events external_meetings crm_update_suggestions "
    "mcp_api_keys mcp_oauth_clients"
).split()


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
    parser = argparse.ArgumentParser(description="Apply the integrations and MCP migration")
    parser.add_argument("--dry-run", action="store_true", help="Check only; do not apply")
    parser.add_argument("--apply", action="store_true", help="Run migration SQL")
    args = parser.parse_args()
    if not args.dry_run and not args.apply:
        parser.error("Specify --dry-run or --apply")
    if not MIGRATION_SQL.is_file():
        print(f"Missing migration file: {MIGRATION_SQL}", file=sys.stderr)
        return 1

    with get_db_session() as db:
        if not table_exists(db, "drill_assignments"):
            print("Run scripts/apply_admin_portal_migration.py first.", file=sys.stderr)
            return 1
        missing = [t for t in TABLES if not table_exists(db, t)]
        if not missing:
            print("Integrations migration is already applied — nothing to do.")
            return 0
        if args.dry_run:
            print(f"Missing tables: {', '.join(missing)}. Run with --apply to add them.")
            return 0
        print(f"Applying {MIGRATION_SQL.name} …")
        db.execute(text("SET LOCAL lock_timeout = '10s'"))
        # Raw cursor: the script is plain SQL, with no bind parameters to interpret.
        with db.connection().connection.cursor() as cur:
            cur.execute(MIGRATION_SQL.read_text(encoding="utf-8"))
        db.commit()
        print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
