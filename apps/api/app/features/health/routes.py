"""
Healthcheck Routes

Includes a DB connectivity test endpoint for Supabase Postgres connectivity verification.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.config import settings
from app.database import database_configuration_hint, engine

router = APIRouter()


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
        config_hint = database_configuration_hint()
        hint = config_hint or (
            "Check apps/api/.env DATABASE_URL / DIRECT_URL points to a reachable Postgres host "
            "and includes sslmode=require for Supabase."
        )
        return JSONResponse(
            status_code=500,
            content={
                "ok": False,
                "db_mode": settings.DB_MODE,
                "error": str(e),
                "hint": hint,
            },
        )
