"""Morning huddle HTTP API — /api/v1/manager/morning-huddle. Rooftop comes from auth."""

from __future__ import annotations

import logging
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import ProgrammingError

from app.features.analytics_v2.overview_kpis import Period, resolve_period
from app.features.auth import AuthContext, require_admin

from . import service
from .schemas import (
    AssignDrillCreate,
    AssignmentOut,
    DigestSettingsUpdate,
    FlaggedCallListOut,
    InventoryImport,
    InventoryImportOut,
    MorningHuddleOut,
    NextDigestOut,
    SpotlightUnitCreate,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/manager/morning-huddle")
admin = require_admin()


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
        if (getattr(e.orig, "pgcode", None) or getattr(e.orig, "sqlstate", None)) != "42P01":
            raise
        logger.error("Morning huddle tables are missing; apply migrations/morning_huddle.sql")
        raise HTTPException(status_code=503, detail="Morning huddle isn't set up yet.") from e


def _period(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    tz: Optional[str] = Query(None, max_length=64),
) -> Optional[Period]:
    return _call(resolve_period, start_date, end_date, tz)


@router.get("", response_model=MorningHuddleOut)
def get_morning_huddle(
    team_id: Optional[UUID] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(3, ge=1, le=20),
    period: Optional[Period] = Depends(_period),
    auth: AuthContext = Depends(admin),
):
    return _call(service.get_huddle, auth, team_id, page, page_size, period)


@router.post("/assign-drill", response_model=AssignmentOut)
def assign_drill(
    body: AssignDrillCreate,
    team_id: Optional[UUID] = Query(None),
    auth: AuthContext = Depends(admin),
):
    return _call(service.assign_drill, auth, team_id, body.scenario_id, body.rep_ids)


@router.post("/spotlight-unit", response_model=AssignmentOut)
def spotlight_unit(
    body: SpotlightUnitCreate,
    team_id: Optional[UUID] = Query(None),
    auth: AuthContext = Depends(admin),
):
    return _call(service.spotlight_unit, auth, team_id, body.unit_id, body.rep_ids)


@router.get("/flagged-calls", response_model=FlaggedCallListOut)
def list_flagged_calls(
    team_id: Optional[UUID] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    period: Optional[Period] = Depends(_period),
    auth: AuthContext = Depends(admin),
):
    return _call(service.list_flagged_calls, auth, team_id, page, page_size, period)


@router.post("/flagged-calls/{session_id}/assign", response_model=AssignmentOut)
def assign_call_roleplay(
    session_id: UUID,
    period: Optional[Period] = Depends(_period),
    auth: AuthContext = Depends(admin),
):
    return _call(service.assign_call_roleplay, auth, session_id, period)


@router.post("/flagged-calls/{session_id}/review")
def review_call(
    session_id: UUID,
    period: Optional[Period] = Depends(_period),
    auth: AuthContext = Depends(admin),
):
    _call(service.review_call, auth, session_id, period)
    return {"reviewed": True}


@router.post("/inventory", response_model=InventoryImportOut)
def import_inventory(body: InventoryImport, auth: AuthContext = Depends(admin)):
    return InventoryImportOut(imported=_call(service.import_inventory, auth, body.units))


@router.put("/digest", response_model=NextDigestOut)
def update_digest(body: DigestSettingsUpdate, auth: AuthContext = Depends(admin)):
    return _call(service.update_digest, auth, body)
