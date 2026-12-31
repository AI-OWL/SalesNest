"""Multi-store switching for dealership admins — /api/v1/admin/stores."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_admin

from . import service
from .schemas import StoreCreate, StoreListOut, StoreSelect

router = APIRouter(prefix="/admin/stores")
admin = require_admin()


def _call(fn, *args):
    try:
        return fn(*args)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("", response_model=StoreListOut)
def list_stores(auth: AuthContext = Depends(admin)):
    return _call(service.list_stores, auth.user_id)


@router.post("", response_model=StoreListOut, status_code=201)
def create_store(body: StoreCreate, auth: AuthContext = Depends(admin)):
    return _call(service.create_store, auth.user_id, body)


@router.put("/active", response_model=StoreListOut)
def select_store(body: StoreSelect, auth: AuthContext = Depends(admin)):
    return _call(service.select_store, auth.user_id, body.store_id)
