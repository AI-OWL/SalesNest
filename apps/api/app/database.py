"""
Backward-compatible shim — database layer lives in ``app.core.database``.

Prefer: ``from app.core.database import get_db, get_db_session, Base, engine``
"""

from app.core.database import (
    Base,
    DATABASE_URL,
    SessionLocal,
    engine,
    get_db,
    get_db_mode,
    get_db_session,
    get_supabase,
    get_supabase_admin,
    supabase,
    supabase_admin,
)

__all__ = [
    "Base",
    "DATABASE_URL",
    "SessionLocal",
    "engine",
    "get_db",
    "get_db_mode",
    "get_db_session",
    "get_supabase",
    "get_supabase_admin",
    "supabase",
    "supabase_admin",
]
