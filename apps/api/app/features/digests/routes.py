"""Daily digests — /api/digests. Org, owner, and scope always come from auth."""

from __future__ import annotations

import hmac
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.exc import ProgrammingError

from app.core.config import settings
from app.features.auth import AuthContext, require_org

from . import schemas as s
from . import service

logger = logging.getLogger(__name__)

router = APIRouter()
cron_router = APIRouter()
member = Depends(require_org())


def _call(fn, *args):
    try:
        return fn(*args)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except LookupError as e:
        if type(e) is not LookupError:  # KeyError/IndexError are bugs
            raise
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ProgrammingError as e:
        if (getattr(e.orig, "pgcode", None) or getattr(e.orig, "sqlstate", None)) not in (
            "42P01",
            "42703",
        ):
            raise
        logger.error("Digest schema is missing; run apply_daily_digests_migration.py: %s", e.orig)
        raise HTTPException(
            status_code=503, detail="The daily digest database migration hasn't been applied yet."
        ) from e


@router.get("", response_model=list[s.DigestOut])
def list_digests(limit: int = Query(14, ge=1, le=60), auth: AuthContext = member):
    return _call(service.history, auth, limit)


@router.get("/latest", response_model=s.LatestDigestOut)
def get_latest(cadence: s.Cadence = Query("morning"), auth: AuthContext = member):
    return _call(service.latest, auth, cadence)


@router.post("/generate", response_model=s.GenerateOut)
def generate(body: s.DigestGenerate, auth: AuthContext = member):
    return _call(service.generate, auth, body.cadence, body.force)


@router.get("/schedules", response_model=s.ScheduleListOut)
def list_schedules(auth: AuthContext = member):
    return _call(service.list_schedules, auth)


@router.put("/schedules/{schedule_id}", response_model=s.ScheduleOut)
def update_schedule(schedule_id: UUID, body: s.ScheduleUpdate, auth: AuthContext = member):
    return _call(service.update_schedule, auth, schedule_id, body)


@cron_router.post("/digests", response_model=s.CronRunOut)
def run_cron(x_cron_secret: Optional[str] = Header(None, alias="X-Cron-Secret")):
    expected = (settings.CRON_SECRET or "").strip().encode()
    if not expected:
        raise HTTPException(status_code=503, detail="CRON_SECRET isn't configured")
    if not hmac.compare_digest(expected, (x_cron_secret or "").encode()):
        raise HTTPException(status_code=401, detail="Unauthorized")
    return _call(service.run_due)
