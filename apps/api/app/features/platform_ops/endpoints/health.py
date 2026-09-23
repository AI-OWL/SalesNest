from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.services.supabase_client import get_supabase_client
from app.features.platform_ops.settings_bridge import Settings, get_settings

router = APIRouter()


@router.get("/health")
async def health(settings: Settings = Depends(get_settings)) -> dict:
    return {
        "status": "ok",
        "service": "salesnest-api",
        "debug": settings.debug,
        "db_mode": settings.db_mode,
    }


@router.get("/health/db")
async def health_db(db: AsyncSession = Depends(get_db)) -> dict:
    result = await db.execute(text("SELECT 1 AS ok"))
    row = result.scalar_one()
    return {"status": "ok", "database": "connected", "result": row}


@router.get("/health/supabase")
async def health_supabase(settings: Settings = Depends(get_settings)) -> dict:
    if settings.db_mode != "supabase":
        return {"status": "skipped", "reason": "DB_MODE is not supabase"}

    client = get_supabase_client()
    if client is None:
        return {"status": "error", "reason": "Supabase client not configured"}

    return {
        "status": "ok",
        "supabase_url": settings.supabase_url,
        "client": "configured",
    }
