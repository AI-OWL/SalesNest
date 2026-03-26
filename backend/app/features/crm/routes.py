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
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.features.auth.routes import get_current_user
from app.services.email_service import send_integration_request_email

from .dto import (
    APIKeyConnectRequest,
    CRMConnectionListResponse,
    CRMConnectionResponse,
    CRMInitResponse,
    CRMProvidersResponse,
    IntegrationRequestCreate,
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


def get_organization_id(user) -> UUID:
    """
    Resolve CRM org scope: prefer Profile.organization_id, else fall back to user id.
    """
    if hasattr(user, "organization_id") and getattr(user, "organization_id", None):
        org_id = user.organization_id
        return UUID(str(org_id)) if isinstance(org_id, str) else org_id
    if isinstance(user, dict) and user.get("organization_id"):
        org_id = user["organization_id"]
        return UUID(str(org_id)) if isinstance(org_id, str) else org_id

    user_id = user.id if hasattr(user, "id") else user.get("id")
    uid = UUID(str(user_id)) if not isinstance(user_id, UUID) else user_id

    try:
        from app.database import get_db_session
        from app.models import Profile

        with get_db_session() as db:
            prof = db.query(Profile).filter(Profile.id == uid).first()
            if prof and prof.organization_id:
                return prof.organization_id
    except Exception as e:
        logger.debug("get_organization_id profile lookup skipped: %s", e)

    return uid


def _crm_bootstrap_sync(user) -> CRMInitResponse:
    """DB + provider list in one worker-thread call (avoids blocking the event loop)."""
    from app.database import get_db_session
    from app.models import CRMConnection, Profile

    from .data import CRMData
    from .providers import list_providers as list_provider_infos

    user_id = user.id if hasattr(user, "id") else user.get("id")
    uid = UUID(str(user_id)) if not isinstance(user_id, UUID) else user_id
    data = CRMData()
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == uid).first()
        org_id = prof.organization_id if prof and prof.organization_id else uid
        rows = (
            db.query(CRMConnection)
            .filter(CRMConnection.organization_id == org_id)
            .order_by(CRMConnection.updated_at.desc())
            .all()
        )
        connections = [data.connection_to_response(r) for r in rows]
    providers = list_provider_infos()
    return CRMInitResponse(providers=providers, connections=connections)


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
async def list_providers(
    user=Depends(get_current_user),
):
    """
    List all available CRM providers.

    Returns metadata about each provider including auth type.
    """
    engine = get_engine()
    return await engine.list_providers()


@router.get("/init", response_model=CRMInitResponse)
async def crm_init_bundle(user=Depends(get_current_user)):
    """
    Providers + connections in one response and one DB round trip.
    Runs ORM work in a thread pool so the event loop stays responsive.
    """
    return await run_in_threadpool(_crm_bootstrap_sync, user)


@router.post("/integration-requests", response_model=MessageResponse)
async def submit_integration_request(
    body: IntegrationRequestCreate,
    user=Depends(get_current_user),
):
    """
    Email the SalesNest team with a new CRM integration request (authenticated user).
    """
    to_addr = (settings.INTEGRATION_REQUEST_TO_EMAIL or "").strip()
    if not to_addr:
        raise HTTPException(
            status_code=500,
            detail="Integration request inbox is not configured",
        )

    website = body.website.strip() if body.website else None
    use_case = body.use_case.strip() if body.use_case else None

    requester_email = user.email if hasattr(user, "email") else ""
    requester_name = user.full_name if hasattr(user, "full_name") else ""

    err = await run_in_threadpool(
        send_integration_request_email,
        to_email=to_addr,
        requester_email=requester_email or "",
        requester_name=requester_name or "",
        crm_name=body.name,
        website=website,
        use_case=use_case,
    )
    if err:
        logger.error("Integration request email failed: %s", err)
        raise HTTPException(
            status_code=502,
            detail="Could not deliver your request. Please try again later.",
        )

    return MessageResponse(message="Request submitted successfully.")


# ============================================================================
# CONNECTION MANAGEMENT
# ============================================================================


@router.get("/connections", response_model=CRMConnectionListResponse)
async def list_connections(
    user=Depends(get_current_user),
):
    """
    List all CRM connections for the organization.
    """
    engine = get_engine()
    org_id = get_organization_id(user)
    return await engine.list_connections(org_id)


@router.get("/connections/{provider}", response_model=CRMConnectionResponse)
async def get_connection(
    provider: str,
    user=Depends(get_current_user),
):
    """
    Get a specific CRM connection.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)
    connection = await engine.get_connection(org_id, provider)

    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")

    return connection


@router.patch("/connections/{provider}/settings", response_model=CRMConnectionResponse)
async def update_connection_settings(
    provider: str,
    settings_update: UpdateConnectionSettingsRequest,
    user=Depends(get_current_user),
):
    """
    Update connection settings (auto-sync, frequency, etc.)
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)

    try:
        connection = await engine.update_connection_settings(
            org_id,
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
    user=Depends(get_current_user),
):
    """
    Disconnect a CRM integration.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)
    success = await engine.disconnect(org_id, provider)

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
    user=Depends(get_current_user),
):
    """
    Get OAuth authorization URL for a provider.

    Redirects to this URL to start the OAuth flow.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)

    # Build redirect URI for OAuth callback
    # Use dedicated callback routes for OAuth providers (they don't like query params)
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"

    try:
        return await engine.get_oauth_url(org_id, provider, redirect_uri)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/connections/{provider}/oauth/callback", response_model=CRMConnectionResponse)
async def oauth_callback(
    provider: str,
    callback: OAuthCallbackRequest,
    request: Request,
    user=Depends(get_current_user),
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
    user=Depends(get_current_user),
):
    """
    Connect to a CRM using API key authentication.

    Used for Follow Up Boss and other API key-based providers.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)

    try:
        connection = await engine.connect_with_api_key(org_id, provider, request_body.api_key)
        return connection
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================================
# SYNC OPERATIONS
# ============================================================================


@router.get("/connections/{provider}/sync/status", response_model=SyncStatusResponse)
async def get_sync_status(
    provider: str,
    user=Depends(get_current_user),
):
    """
    Get the current sync status for a connection.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)
    return await engine.get_sync_status(org_id, provider)


@router.get("/connections/{provider}/sync")
async def sync_leads(
    provider: str,
    limit: Optional[int] = Query(None, description="Maximum leads to sync"),
    user=Depends(get_current_user),
):
    """
    Trigger a lead sync from the CRM.

    Returns a streaming response with sync progress events (SSE).
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)
    raw_user_id = user.id if hasattr(user, "id") else user.get("id")
    user_id = UUID(raw_user_id) if isinstance(raw_user_id, str) else raw_user_id

    async def event_generator():
        """Generate SSE events for sync progress."""
        try:
            async for event in engine.sync_leads(org_id, user_id, provider, limit):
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
