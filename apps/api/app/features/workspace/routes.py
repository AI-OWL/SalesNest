"""
Workspace integration API — OAuth, connections, sync, webhooks, MCP tool registry.
"""

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request

from app.config import settings
from app.features.auth.routes import get_current_user
from app.features.company_dna.deps import require_manager
from app.features.crm.routes import get_organization_id

from .coaching_routes import router as coaching_alerts_router
from .dto import (
    ApiKeyConnectRequest,
    McpToolRegistryListResponse,
    OAuthCallbackRequest,
    OAuthURLResponse,
    UpdateMcpToolRequest,
    UpdateWorkspaceConnectionRequest,
    WorkspaceConnectionListResponse,
    WorkspaceConnectionResponse,
    WorkspaceProvidersResponse,
)
from .engine import WorkspaceEngine
from .ingestion_service import WorkspaceIngestionService

logger = logging.getLogger(__name__)
router = APIRouter()

_engine: Optional[WorkspaceEngine] = None


def get_engine() -> WorkspaceEngine:
    global _engine
    if _engine is None:
        _engine = WorkspaceEngine()
    return _engine


@router.get("/providers", response_model=WorkspaceProvidersResponse)
async def list_providers(user=Depends(get_current_user)):
    return await get_engine().list_providers()


@router.get("/connections", response_model=WorkspaceConnectionListResponse)
async def list_connections(user=Depends(require_manager())):
    org_id = get_organization_id(user)
    return await get_engine().list_connections(org_id)


@router.get("/connections/{provider}/oauth/url", response_model=OAuthURLResponse)
async def get_oauth_url(provider: str, user=Depends(require_manager())):
    org_id = get_organization_id(user)
    engine = get_engine()
    try:
        if provider == "google_drive":
            from app.features.auth.oauth_gdrive import get_google_drive_oauth_url

            return await get_google_drive_oauth_url(engine, org_id)
        if provider == "slack":
            from app.features.auth.oauth_slack import get_slack_oauth_url

            return await get_slack_oauth_url(engine, org_id)
        redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"
        return await engine.get_oauth_url(org_id, provider, redirect_uri)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/connections/{provider}/oauth/callback", response_model=WorkspaceConnectionResponse)
async def oauth_callback(
    provider: str,
    body: OAuthCallbackRequest,
    user=Depends(require_manager()),
):
    engine = get_engine()
    try:
        if provider == "google_drive":
            from app.features.auth.oauth_gdrive import handle_google_drive_oauth_callback

            return await handle_google_drive_oauth_callback(engine, body)
        if provider == "slack":
            from app.features.auth.oauth_slack import handle_slack_oauth_callback

            return await handle_slack_oauth_callback(engine, body)
        redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"
        return await engine.handle_oauth_callback(provider, body.code, body.state, redirect_uri)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/connections/{provider}/connect", response_model=WorkspaceConnectionResponse)
async def connect_api_key(
    provider: str,
    body: ApiKeyConnectRequest,
    user=Depends(require_manager()),
):
    org_id = get_organization_id(user)
    try:
        return await get_engine().handle_api_key_connect(org_id, provider, body.api_key)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/connections/{provider}", response_model=WorkspaceConnectionResponse)
async def update_connection(
    provider: str,
    body: UpdateWorkspaceConnectionRequest,
    user=Depends(require_manager()),
):
    org_id = get_organization_id(user)
    result = await get_engine().update_connection(
        org_id,
        provider,
        watch_enabled=body.watch_enabled,
        sync_mode=body.sync_mode,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Connection not found")
    return result


@router.delete("/connections/{provider}")
async def disconnect(provider: str, user=Depends(require_manager())):
    org_id = get_organization_id(user)
    ok = await get_engine().disconnect(org_id, provider)
    if not ok:
        raise HTTPException(status_code=404, detail="Connection not found")
    return {"ok": True}


@router.post("/connections/{provider}/sync")
async def manual_sync(
    provider: str,
    background_tasks: BackgroundTasks,
    user=Depends(require_manager()),
):
    org_id = get_organization_id(user)
    engine = get_engine()
    row = engine.data.get_connection_row(org_id, provider)
    if not row:
        raise HTTPException(status_code=404, detail="Connection not found")

    async def _run():
        await engine.ingestion.run_pull_sync(row, trigger="manual")

    background_tasks.add_task(_run)
    return {"status": "started", "provider": provider}


@router.post("/webhooks/{provider}")
async def provider_webhook(provider: str, request: Request, background_tasks: BackgroundTasks):
    """Backward-compatible webhook path — delegates to ``features.webhooks``."""
    from app.features.webhooks.router import provider_webhook as _dispatch

    return await _dispatch(provider, request, background_tasks)


@router.get("/mcp-tools", response_model=McpToolRegistryListResponse)
async def list_mcp_tools(user=Depends(require_manager())):
    org_id = get_organization_id(user)
    tools = await get_engine().data.list_mcp_tools(org_id)
    return McpToolRegistryListResponse(tools=tools)


@router.patch("/mcp-tools/{tool_id}")
async def update_mcp_tool(
    tool_id: str,
    body: UpdateMcpToolRequest,
    user=Depends(require_manager()),
):
    org_id = get_organization_id(user)
    result = await get_engine().data.update_mcp_tool(
        org_id,
        tool_id,
        enabled=body.enabled,
        visibility_roles=body.visibility_roles,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Tool not found")
    return result


router.include_router(coaching_alerts_router)
