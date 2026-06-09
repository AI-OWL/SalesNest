"""Pytest defaults — mirror GitHub Actions backend-test env (no local .env DB)."""

from __future__ import annotations

import os

# Override before app.settings loads (pydantic env beats .env file).
os.environ["DB_MODE"] = "local"
os.environ["DATABASE_URL"] = "postgresql://u:p@localhost/d"
os.environ["DIRECT_URL"] = ""
os.environ["SUPABASE_URL"] = "https://x.supabase.co"
os.environ["SUPABASE_ANON_KEY"] = "x"
os.environ["OPENAI_API_KEY"] = "x"

from app.bootstrap_paths import ensure_app_paths

ensure_app_paths()
