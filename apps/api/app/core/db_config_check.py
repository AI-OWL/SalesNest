"""Detect placeholder database settings copied from .env.example."""

from __future__ import annotations

import re
from typing import Optional

_PLACEHOLDER_MARKERS = (
    "YOUR_PROJECT",
    "YOUR_PASSWORD",
    "your-supabase",
    "aws-0-REGION",
    "REGION.pooler",
    "your-supabase-anon-key",
    "your-supabase-jwt-secret",
)

_PLACEHOLDER_HOST = re.compile(r"aws-0-REGION\.pooler\.supabase\.com", re.I)


def database_url_looks_like_placeholder(url: Optional[str]) -> bool:
    if not url:
        return False
    if _PLACEHOLDER_HOST.search(url):
        return True
    upper = url.upper()
    return any(marker.upper() in upper for marker in _PLACEHOLDER_MARKERS)


def database_config_error_message(db_mode: str, database_url: Optional[str]) -> Optional[str]:
    """Return a user-facing hint when .env was never filled in, else None."""
    if not database_url_looks_like_placeholder(database_url):
        return None

    if db_mode == "local":
        return (
            "Database URL still contains placeholder values. "
            "Edit apps/api/.env and set DATABASE_URL to your local Postgres "
            "(default: postgresql://postgres:postgres@localhost:5432/salesnest)."
        )

    return (
        "Database is not configured: apps/api/.env still has placeholder values from .env.example "
        "(e.g. YOUR_PROJECT or aws-0-REGION.pooler.supabase.com). "
        "Open Supabase Dashboard → Project Settings → Database → Connection string, "
        "copy the Transaction pooler URI (port 6543), and set DIRECT_URL in apps/api/.env. "
        "Also set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_JWT_SECRET."
    )
