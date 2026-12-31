"""Unified integrations HTTP API."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse

from app.features.auth import AuthContext, require_org
from app.features.auth.role_model import is_admin_role

from .mcp_protocol import handle_mcp_request
from .schemas import (
    IntegrationAuditListOut,
    IntegrationConnectIn,
    IntegrationConnectOut,
    IntegrationEventListOut,
    IntegrationItemOut,
    IntegrationListOut,
    IntegrationSettingsIn,
    McpKeyCreateIn,
    McpKeyListOut,
    McpKeyOut,
)
from .service import IntegrationsService, mcp_endpoint

logger = logging.getLogger(__name__)
router = APIRouter()
mcp_router = APIRouter()


def _service() -> IntegrationsService:
    return IntegrationsService()


def _require_admin(auth: AuthContext) -> None:
    if not is_admin_role(auth.role) and not auth.is_admin:
        raise HTTPException(status_code=403, detail="Admin access required")


@router.get("", response_model=IntegrationListOut)
@router.get("/", response_model=IntegrationListOut)
def list_integrations(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    auth: AuthContext = Depends(require_org()),
):
    try:
        return _service().list_integrations(
            auth.org_id,
            auth.user_id,
            auth.role,
            search=search,
            category=category,
            status=status,
        )
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/{provider}/connect", response_model=IntegrationConnectOut)
async def connect_provider(
    provider: str,
    body: IntegrationConnectIn | None = None,
    auth: AuthContext = Depends(require_org()),
):
    payload = body or IntegrationConnectIn()
    try:
        return await _service().connect(
            auth.org_id,
            auth.user_id,
            auth.role,
            provider,
            api_key=payload.api_key,
            actor_label=auth.email,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{provider}/callback")
async def oauth_callback(
    provider: str,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
):
    if error:
        return RedirectResponse(
            url=f"/settings/integrations?error={error}&provider={provider}",
            status_code=302,
        )
    if not code or not state:
        raise HTTPException(status_code=400, detail="Missing code or state")
    try:
        await _service().complete_oauth(provider, code, state)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    from app.core.config import settings

    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}/settings/integrations?provider={provider}&connected=1",
        status_code=302,
    )


@router.post("/{provider}/sync", response_model=IntegrationItemOut)
async def sync_provider(provider: str, auth: AuthContext = Depends(require_org())):
    try:
        return await _service().sync(auth.org_id, auth.user_id, provider, actor_label=auth.email)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/{provider}")
async def disconnect_provider(provider: str, auth: AuthContext = Depends(require_org())):
    try:
        await _service().disconnect(
            auth.org_id, auth.user_id, auth.role, provider, actor_label=auth.email
        )
        return {"ok": True, "provider": provider, "status": "disconnected"}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch("/{provider}/settings", response_model=IntegrationItemOut)
def update_settings(
    provider: str,
    body: IntegrationSettingsIn,
    auth: AuthContext = Depends(require_org()),
):
    patch = body.model_dump(exclude_none=True)
    extra = patch.pop("config_json", None) or {}
    patch.update(extra)
    try:
        return _service().update_settings(
            auth.org_id, auth.user_id, provider, patch, actor_label=auth.email
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{provider}/events", response_model=IntegrationEventListOut)
def list_provider_events(provider: str, auth: AuthContext = Depends(require_org())):
    events = _service().list_events(auth.org_id, provider=provider)
    return IntegrationEventListOut(events=events)


@router.get("/events/feed", response_model=IntegrationEventListOut)
def list_all_events(auth: AuthContext = Depends(require_org())):
    return IntegrationEventListOut(events=_service().list_events(auth.org_id))


@router.get("/mcp/keys", response_model=McpKeyListOut)
def list_mcp_keys(auth: AuthContext = Depends(require_org())):
    _require_admin(auth)
    return McpKeyListOut(keys=_service().list_mcp_keys(auth.org_id), endpoint=mcp_endpoint())


@router.post("/mcp/keys", response_model=McpKeyOut)
def create_mcp_key(body: McpKeyCreateIn, auth: AuthContext = Depends(require_org())):
    _require_admin(auth)
    return _service().create_mcp_key(
        auth.org_id, auth.user_id, body.name, body.scopes, actor_label=auth.email
    )


@router.delete("/mcp/keys/{key_id}")
def revoke_mcp_key(key_id: UUID, auth: AuthContext = Depends(require_org())):
    _require_admin(auth)
    try:
        _service().revoke_mcp_key(auth.org_id, auth.user_id, key_id, actor_label=auth.email)
        return {"ok": True}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/mcp/audit", response_model=IntegrationAuditListOut)
def list_mcp_audit(auth: AuthContext = Depends(require_org())):
    return IntegrationAuditListOut(items=_service().list_audit(auth.org_id))


@mcp_router.api_route("", methods=["GET", "POST"])
@mcp_router.api_route("/", methods=["GET", "POST"])
async def mcp_endpoint_handler(request: Request):
    return await handle_mcp_request(request)
