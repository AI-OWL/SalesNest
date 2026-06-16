#!/usr/bin/env python3
"""Seed local dev salesrep (dev-salesrep-token) in profiles.

Usage (from apps/api):

  PYTHONPATH=. python scripts/ensure_dev_salesrep_user.py
"""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database import get_db_session  # noqa: E402
from app.features.auth.dev_auth import (  # noqa: E402
    DEV_SALESREP_EMAIL,
    DEV_SALESREP_USER_ID,
    ensure_dev_salesrep_profile,
)


def main() -> int:
    print(f"Ensuring local dev salesrep: {DEV_SALESREP_EMAIL} ({DEV_SALESREP_USER_ID})")
    try:
        with get_db_session() as db:
            profile = ensure_dev_salesrep_profile(db)
            print(
                f"OK — profile id={profile.id} role={profile.role} "
                f"org={profile.organization_id}"
            )
    except Exception as exc:
        print(f"Failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
