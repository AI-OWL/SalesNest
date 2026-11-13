"""
Database Connection - SQLAlchemy for both local PostgreSQL and Supabase

Uses SQLAlchemy as the unified data access layer. Both local PostgreSQL
and Supabase (which is PostgreSQL) work with SQLAlchemy.
"""

import logging
from contextlib import contextmanager
from typing import Generator, Optional

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.core.db_config_check import (
    database_config_error_message,
    database_url_looks_like_placeholder,
)

log = logging.getLogger(__name__)

# Build the database URL
if settings.DB_MODE == "local":
    # Local PostgreSQL
    DATABASE_URL = settings.DATABASE_URL
else:
    # Supabase - prioritize DIRECT_URL (connection pooler) if available
    # Then check DATABASE_URL, then construct from SUPABASE_URL and SUPABASE_DB_PASSWORD
    if settings.DIRECT_URL:
        # Use DIRECT_URL from Supabase (connection pooler - IPv4 compatible)
        # Convert postgresql:// to postgresql+psycopg2:// for SQLAlchemy
        # Password should already be URL-encoded in .env file
        if settings.DIRECT_URL.startswith("postgresql://"):
            DATABASE_URL = settings.DIRECT_URL.replace("postgresql://", "postgresql+psycopg2://", 1)
        elif settings.DIRECT_URL.startswith("postgresql+psycopg2://"):
            DATABASE_URL = settings.DIRECT_URL
        else:
            DATABASE_URL = f"postgresql+psycopg2://{settings.DIRECT_URL.split('://', 1)[1] if '://' in settings.DIRECT_URL else settings.DIRECT_URL}"
    elif settings.DATABASE_URL and "localhost" not in settings.DATABASE_URL:
        # DATABASE_URL is set and doesn't point to localhost - use it
        DATABASE_URL = settings.DATABASE_URL
    elif settings.SUPABASE_URL and settings.SUPABASE_DB_PASSWORD:
        # Construct from Supabase URL
        # Extract project ref from SUPABASE_URL (e.g., https://xxxxx.supabase.co -> xxxxx)
        import re
        from urllib.parse import quote

        match = re.search(r"https://([^.]+)\.supabase\.co", settings.SUPABASE_URL)
        if match:
            project_ref = match.group(1)
            # URL-encode the password in case it contains special characters like @
            encoded_password = quote(settings.SUPABASE_DB_PASSWORD, safe="")
            # Try connection pooler first (IPv4 compatible, works without IPv4 add-on)
            # Format: aws-0-[region].[project-ref].pooler.supabase.com
            # Default to us-east-1 if region not specified
            # Note: You may need to check your Supabase dashboard for the correct pooler endpoint
            # For now, try the direct connection format first, but user should check Supabase dashboard
            DATABASE_URL = f"postgresql+psycopg2://postgres:{encoded_password}@db.{project_ref}.supabase.co:5432/postgres?sslmode=require"
        else:
            # Fallback to DATABASE_URL if we can't parse
            DATABASE_URL = settings.DATABASE_URL
    else:
        # Fallback to DATABASE_URL
        DATABASE_URL = settings.DATABASE_URL


_DB_CONFIG_HINT = database_config_error_message(settings.DB_MODE, DATABASE_URL)
if _DB_CONFIG_HINT:
    log.error("[Database] %s", _DB_CONFIG_HINT)
elif database_url_looks_like_placeholder(DATABASE_URL):
    log.error(
        "[Database] DIRECT_URL/DATABASE_URL looks like a template — API requests that hit Postgres will fail."
    )


def database_configuration_hint() -> Optional[str]:
    """Non-None when .env still contains example placeholders."""
    return _DB_CONFIG_HINT or database_config_error_message(settings.DB_MODE, DATABASE_URL)


# Create SQLAlchemy engine
_statement_timeout_ms = max(1, int(settings.DB_STATEMENT_TIMEOUT_SECONDS)) * 1000
_connect_args: dict = {
    "options": f"-c statement_timeout={_statement_timeout_ms}",
}

_use_supabase_tx_pooler = (
    "pooler.supabase.com" in (DATABASE_URL or "") and ":6543" in (DATABASE_URL or "")
)

_engine_kwargs: dict = {
    "echo": False,
    "connect_args": _connect_args,
}

# Transaction pooler (6543): avoid QueuePool on top of PgBouncer — prevents
# "QueuePool limit reached" under bursty dev traffic (integrations OAuth + dashboards).
if _use_supabase_tx_pooler:
    _engine_kwargs["poolclass"] = NullPool
    log.info("Database: NullPool + Supabase transaction pooler (port 6543)")
else:
    _engine_kwargs.update(
        {
            "pool_pre_ping": True,
            "pool_recycle": 200,
            "pool_size": settings.DB_POOL_SIZE,
            "max_overflow": settings.DB_MAX_OVERFLOW,
            "pool_timeout": max(1, int(settings.DB_POOL_TIMEOUT)),
        }
    )

# Supabase session mode (pooler:5432) enforces a low per-project cap; many app connections fill it.
if "pooler.supabase.com" in (DATABASE_URL or "") and ":5432" in (DATABASE_URL or ""):
    cap = settings.DB_POOL_SIZE + settings.DB_MAX_OVERFLOW
    if cap > 12:
        log.warning(
            "DIRECT_URL uses the Supabase session pooler (port 5432). "
            "DB_POOL_SIZE+DB_MAX_OVERFLOW=%s is high; (workers × that total) can exceed the pooler cap. "
            "Keep DB_POOL_SIZE/DB_MAX_OVERFLOW near 5+5, or switch DIRECT_URL to the transaction pooler (port 6543).",
            cap,
        )

engine = create_engine(
    DATABASE_URL,
    **_engine_kwargs,
)

Base = declarative_base()

# Session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """
    FastAPI dependency for database sessions.

    Usage:
        @app.get("/items")
        def get_items(db: Session = Depends(get_db)):
            return db.query(Item).all()
    """
    db = SessionLocal()
    try:
        from app.enterprise.tenant import apply_tenant_guc

        apply_tenant_guc(db)
        yield db
    finally:
        db.close()


@contextmanager
def get_db_session() -> Generator[Session, None, None]:
    """
    Context manager for database sessions (for use outside FastAPI routes).

    Usage:
        with get_db_session() as db:
            db.query(Persona).all()
    """
    db = SessionLocal()
    try:
        from app.enterprise.tenant import apply_tenant_guc

        apply_tenant_guc(db)
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_db_mode() -> str:
    """Return the current database mode ('local' or 'supabase')"""
    return settings.DB_MODE


# Legacy Supabase client support (for auth only in supabase mode)
supabase = None
supabase_admin = None

if settings.DB_MODE == "supabase" and settings.SUPABASE_URL:
    try:
        from supabase import Client, create_client

        from app.utils.httpx_compat import ensure_proxy_keyword_support

        ensure_proxy_keyword_support()

        supabase: Client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)

        supabase_admin: Client = create_client(
            settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY
        )
    except Exception as e:
        print(f"Warning: Could not initialize Supabase client: {e}")


def get_supabase(token: Optional[str] = None):
    """
    Get Supabase client (for auth operations only).
    Data operations should use SQLAlchemy via get_db() or get_db_session().
    """
    if settings.DB_MODE == "local" or not supabase:
        return None

    if token:
        from supabase import create_client

        client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
        client.postgrest.auth(token)
        return client
    return supabase


def get_supabase_admin():
    """
    Get Supabase admin client (for auth operations only).
    Data operations should use SQLAlchemy via get_db() or get_db_session().
    """
    if settings.DB_MODE == "local" or not supabase_admin:
        return None
    return supabase_admin
