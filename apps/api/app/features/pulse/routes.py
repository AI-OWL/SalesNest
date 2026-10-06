"""Pulse HTTP. Industry and dealership are taken from the session."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context

from .errors import PulseError
from .schemas import PulseItemOut, PulseListOut
from .service import PulseService

router = APIRouter()


def _run(fn):
    try:
        return fn()
    except PulseError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@router.get("/industry", response_model=PulseListOut)
def industry_pulse(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).industry_feed(auth))


@router.get("/store", response_model=PulseListOut)
def store_pulse(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).store_feed(auth))


@router.get("/industry/{item_id}/expand", response_model=PulseItemOut)
def expand_industry(
    item_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).expand_industry(auth, item_id))


@router.get("/store/{item_id}/expand", response_model=PulseItemOut)
def expand_store(
    item_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    return _run(lambda: PulseService(db).expand_store(auth, item_id))
