"""Knowledge base connectors — /api/admin/connectors."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Query

from app.features.auth import AuthContext

from . import connector_schemas as cs
from . import connectors
from . import schemas as s
from .routes import _call, _done, admin

router = APIRouter(prefix="/connectors")


@router.get("", response_model=cs.ConnectorsOut)
def list_connectors(auth: AuthContext = admin):
    return _call(connectors.list_connectors, auth)


@router.get("/approvals/{thread_id}", response_model=cs.ApprovalOut)
def approval(thread_id: UUID, auth: AuthContext = admin):
    return _call(connectors.approval, auth, thread_id)


@router.post("/approvals/{thread_id}/{message_id}", response_model=s.KotaThreadDetailOut)
def approve(thread_id: UUID, message_id: UUID, auth: AuthContext = admin):
    return _call(connectors.approve, auth, thread_id, message_id)


@router.post("/{app_id}/connect", response_model=cs.ConnectOut)
def connect(app_id: str, body: cs.ConnectIn, auth: AuthContext = admin):
    return _call(connectors.connect, auth, app_id, body)


@router.post("/{app_id}/callback", response_model=cs.CallbackOut)
def callback(app_id: str, body: cs.CallbackIn, auth: AuthContext = admin):
    return _call(connectors.callback, auth, app_id, body)


@router.get("/{app_id}/items", response_model=list[cs.ConnectorItemOut])
def items(app_id: str, q: str = Query("", max_length=100), auth: AuthContext = admin):
    return _call(connectors.list_items, auth, app_id, q)


@router.post("/{app_id}/import", response_model=cs.ImportOut)
def import_items(app_id: str, body: cs.ImportIn, auth: AuthContext = admin):
    return _call(connectors.import_items, auth, app_id, body)


@router.post("/{app_id}/refresh", response_model=cs.ImportOut)
def refresh(app_id: str, auth: AuthContext = admin):
    return _call(connectors.refresh_items, auth, app_id)


@router.patch("/{app_id}/{mode}", response_model=s.OkOut)
def set_access(app_id: str, mode: cs.AuthMode, body: cs.AccessIn, auth: AuthContext = admin):
    return _done(connectors.set_access, auth, app_id, mode, body)


@router.delete("/{app_id}/{mode}", response_model=s.OkOut)
def disconnect(app_id: str, mode: cs.AuthMode, auth: AuthContext = admin):
    return _done(connectors.disconnect, auth, app_id, mode)
