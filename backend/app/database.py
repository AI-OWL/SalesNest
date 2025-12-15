"""
Database Connection - SQLAlchemy for both local PostgreSQL and Supabase

Uses SQLAlchemy as the unified data access layer. Both local PostgreSQL
and Supabase (which is PostgreSQL) work with SQLAlchemy.
"""
from typing import Optional, Generator
from contextlib import contextmanager

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session

from app.config import settings


# Build the database URL
if settings.DB_MODE == "local":
    # Local PostgreSQL
    DATABASE_URL = settings.DATABASE_URL
else:
    # Supabase - construct PostgreSQL connection string from Supabase URL
    # Supabase direct connection: postgresql://postgres:[password]@db.[project-ref].supabase.co:5432/postgres
    # For now, we'll require DATABASE_URL to be set for Supabase mode too
    # This allows direct PostgreSQL connection which is more reliable than the REST API
    DATABASE_URL = settings.DATABASE_URL


# Create SQLAlchemy engine
engine = create_engine(
    DATABASE_URL,
    echo=False,  # Disable SQL query logging (too verbose)
    pool_pre_ping=True,  # Verify connections before using
    pool_size=5,
    max_overflow=10
)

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

        supabase: Client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_ANON_KEY
        )

        supabase_admin: Client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SERVICE_ROLE_KEY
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
