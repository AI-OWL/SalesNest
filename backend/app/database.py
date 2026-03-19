"""
Database Connection - SQLAlchemy for both local PostgreSQL and Supabase

Uses SQLAlchemy as the unified data access layer. Both local PostgreSQL
and Supabase (which is PostgreSQL) work with SQLAlchemy.
"""

from contextlib import contextmanager
from typing import Generator, Optional

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from app.config import settings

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


# Create SQLAlchemy engine
engine = create_engine(
    DATABASE_URL,
    echo=False,  # Disable SQL query logging (too verbose)
    pool_pre_ping=True,  # Verify connections before using
    pool_size=settings.DB_POOL_MIN_SIZE,
    max_overflow=max(
        settings.DB_POOL_MAX_OVERFLOW,
        settings.DB_POOL_MAX_SIZE - settings.DB_POOL_MIN_SIZE,
    ),
    pool_timeout=settings.DB_POOL_TIMEOUT_SEC,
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
