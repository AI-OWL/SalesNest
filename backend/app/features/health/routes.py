"""
Healthcheck Routes

Includes a DB connectivity test endpoint for Supabase Postgres connectivity verification.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.config import settings
from app.database import engine
from app.performance.redis_pool import get_redis
from app.tasks.celery_app import celery_app

router = APIRouter()


def check_db_sync() -> tuple[bool, str]:
    try:
        with engine.connect() as conn:
            conn.execute(text("select 1"))
        return True, "ok"
    except Exception as exc:
        return False, str(exc)


async def check_redis_async() -> tuple[bool, str]:
    try:
        r = await get_redis()
        pong = await r.ping()
        if pong:
            return True, "ok"
        return False, "redis ping returned false"
    except Exception as exc:
        return False, str(exc)


def check_celery_sync() -> tuple[bool, str]:
    if celery_app is None:
        return False, "celery dependency is not installed"
    try:
        inspector = celery_app.control.inspect(timeout=1.0)
        stats = inspector.stats() if inspector else None
        if stats:
            return True, "ok"
        return False, "no active celery workers"
    except Exception as exc:
        return False, str(exc)


@router.get("/db")
async def db_connectivity_check():
    """
    Verifies database connectivity by executing a trivial query.

    Returns 200 with basic DB info when OK, else 500 with error text.
    """
    try:
        with engine.connect() as conn:
            one = conn.execute(text("select 1")).scalar()
            version = conn.execute(text("select version()")).scalar()

        return {
            "ok": True,
            "db_mode": settings.DB_MODE,
            "select_1": int(one) if one is not None else None,
            "version": version,
        }
    except Exception as e:
        # Return a normal response (not an unhandled exception) so CORS headers can be applied.
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "db_mode": settings.DB_MODE,
                "error": str(e),
                "hint": "Check backend/.env DATABASE_URL points to Supabase Postgres (not localhost) and includes sslmode=require.",
            },
        )


@router.get("/dependencies")
async def dependencies_health():
    db_ok, db_msg = check_db_sync()
    redis_ok, redis_msg = await check_redis_async()
    celery_ok, celery_msg = check_celery_sync()
    ok = db_ok and redis_ok and celery_ok
    status_code = 200 if ok else 503
    return JSONResponse(
        status_code=status_code,
        content={
            "ok": ok,
            "db": {"ok": db_ok, "detail": db_msg},
            "redis": {"ok": redis_ok, "detail": redis_msg},
            "celery": {"ok": celery_ok, "detail": celery_msg},
            "db_mode": settings.DB_MODE,
        },
    )
