"""
CRM API Routes

Endpoints for CRM connection management and sync operations.
"""

import json
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse, StreamingResponse
from pydantic import BaseModel

from app.config import settings
from app.features.auth import AuthContext, require_org

from .dto import (
    APIKeyConnectRequest,
    CRMConnectionListResponse,
    CRMConnectionResponse,
    CRMProvidersResponse,
    MessageResponse,
    OAuthCallbackRequest,
    OAuthURLResponse,
    SyncProgressEvent,
    SyncStatusResponse,
)
from .engine import CRMEngine
from .providers import get_provider_ids
from .providers.base import AuthType, CRMAuthError, CRMProviderError

logger = logging.getLogger(__name__)
router = APIRouter()

# Singleton engine instance to preserve OAuth state between requests
_engine_instance: CRMEngine = None


def get_engine() -> CRMEngine:
    """Get CRM engine singleton instance."""
    global _engine_instance
    if _engine_instance is None:
        _engine_instance = CRMEngine()
    return _engine_instance


# ============================================================================
# REQUEST/RESPONSE MODELS
# ============================================================================


class UpdateConnectionSettingsRequest(BaseModel):
    """Request model for updating connection settings"""

    auto_sync_enabled: Optional[bool] = None
    sync_frequency: Optional[str] = None


# ============================================================================
# PROVIDER DISCOVERY
# ============================================================================


@router.get("/providers", response_model=CRMProvidersResponse)
async def list_providers(auth: AuthContext = Depends(require_org())):
    """
    List all available CRM providers.

    Returns metadata about each provider including auth type.
    """
    engine = get_engine()
    return await engine.list_providers()


# ============================================================================
# CONNECTION MANAGEMENT
# ============================================================================


@router.get("/connections", response_model=CRMConnectionListResponse)
async def list_connections(auth: AuthContext = Depends(require_org())):
    """
    List all CRM connections for the organization.
    """
    engine = get_engine()
    return await engine.list_connections(auth.org_id)


@router.get("/connections/{provider}", response_model=CRMConnectionResponse)
async def get_connection(
    provider: str,
    auth: AuthContext = Depends(require_org()),
):
    """
    Get a specific CRM connection.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    connection = await engine.get_connection(auth.org_id, provider)

    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")

    return connection


@router.patch("/connections/{provider}/settings", response_model=CRMConnectionResponse)
async def update_connection_settings(
    provider: str,
    settings_update: UpdateConnectionSettingsRequest,
    auth: AuthContext = Depends(require_org()),
):
    """
    Update connection settings (auto-sync, frequency, etc.)
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()

    try:
        connection = await engine.update_connection_settings(
            auth.org_id,
            provider,
            settings_update.auto_sync_enabled,
            settings_update.sync_frequency,
        )

        if not connection:
            raise HTTPException(status_code=404, detail="Connection not found")

        return connection
    except Exception as e:
        logger.error(f"Failed to update settings: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/connections/{provider}", response_model=MessageResponse)
async def disconnect(
    provider: str,
    auth: AuthContext = Depends(require_org()),
):
    """
    Disconnect a CRM integration.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    success = await engine.disconnect(auth.org_id, provider)

    if not success:
        raise HTTPException(status_code=404, detail="Connection not found")

    return MessageResponse(message=f"{provider} disconnected successfully")


# ============================================================================
# OAUTH FLOW (HubSpot, Salesforce)
# ============================================================================


@router.get("/connections/{provider}/oauth/url", response_model=OAuthURLResponse)
async def get_oauth_url(
    provider: str,
    request: Request,
    auth: AuthContext = Depends(require_org()),
):
    """
    Get OAuth authorization URL for a provider.

    Redirects to this URL to start the OAuth flow.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()

    # Build redirect URI for OAuth callback
    # Use dedicated callback routes for OAuth providers (they don't like query params)
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"

    try:
        return await engine.get_oauth_url(auth.org_id, provider, redirect_uri)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/connections/{provider}/oauth/callback", response_model=CRMConnectionResponse)
async def oauth_callback(
    provider: str,
    callback: OAuthCallbackRequest,
    request: Request,
    auth: AuthContext = Depends(require_org()),
):
    """
    Handle OAuth callback and exchange code for tokens.

    Called by frontend after OAuth redirect with code and state.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    # Build redirect URI (must match what was used in authorization)
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"

    engine = get_engine()

    try:
        connection = await engine.handle_oauth_callback(
            provider, callback.code, callback.state, redirect_uri
        )
        return connection
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except CRMAuthError as e:
        raise HTTPException(status_code=401, detail=str(e))


# ============================================================================
# API KEY CONNECTION (Follow Up Boss)
# ============================================================================


@router.post("/connections/{provider}/connect", response_model=CRMConnectionResponse)
async def connect_with_api_key(
    provider: str,
    request_body: APIKeyConnectRequest,
    auth: AuthContext = Depends(require_org()),
):
    """
    Connect to a CRM using API key authentication.

    Used for Follow Up Boss and other API key-based providers.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()

    try:
        connection = await engine.connect_with_api_key(
            auth.org_id, provider, request_body.api_key
        )
        return connection
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================================
# SYNC OPERATIONS
# ============================================================================


@router.get("/connections/{provider}/sync/status", response_model=SyncStatusResponse)
async def get_sync_status(
    provider: str,
    auth: AuthContext = Depends(require_org()),
):
    """
    Get the current sync status for a connection.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    return await engine.get_sync_status(auth.org_id, provider)


@router.get("/connections/{provider}/sync")
async def sync_leads(
    provider: str,
    limit: Optional[int] = Query(None, description="Maximum leads to sync"),
    auth: AuthContext = Depends(require_org()),
):
    """
    Trigger a lead sync from the CRM.

    Returns a streaming response with sync progress events (SSE).
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()

    async def event_generator():
        """Generate SSE events for sync progress."""
        try:
            async for event in engine.sync_leads(
                auth.org_id, auth.user_id, provider, limit
            ):
                # Format as SSE
                data = json.dumps(event.model_dump(), default=str)
                yield f"data: {data}\n\n"
        except Exception as e:
            logger.error(f"Sync streaming error: {e}")
            error_data = json.dumps({"type": "error", "message": str(e)})
            yield f"data: {error_data}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "Access-Control-Allow-Origin": "*",
        },
    )
