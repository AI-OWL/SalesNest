"""
CRM API Routes

Endpoints for CRM connection management and sync operations.
"""

import json
import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse, StreamingResponse
from pydantic import BaseModel, Field

from app.config import settings
from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import CRMConnection, Profile
from app.services.email_service import send_integration_request_email

from .dto import (
    APIKeyConnectRequest,
    ConnectionStatus,
    CRMConnectionListResponse,
    CRMConnectionResponse,
    CrmEnrichmentStartRequest,
    CrmEnrichmentStatusResponse,
    CRMPreviewResponse,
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
    Get organization ID for the authenticated user.

    JWTUser from get_current_user has no organization_id; it must be loaded from Profile.
    AuthContext from require_* deps exposes org_id and user_id directly.
    Never use user id / profile id as a substitute for org id (breaks HubSpot OAuth state).
    """
    org_id: Optional[UUID] = None
    if hasattr(user, "org_id") and getattr(user, "org_id", None) is not None:
        raw = user.org_id
        org_id = UUID(str(raw)) if not isinstance(raw, UUID) else raw
    elif hasattr(user, "organization_id") and getattr(user, "organization_id", None) is not None:
        raw = user.organization_id
        org_id = UUID(raw) if isinstance(raw, str) else raw
    elif isinstance(user, dict) and user.get("organization_id"):
        raw = user["organization_id"]
        org_id = UUID(raw) if isinstance(raw, str) else raw

    if org_id is not None:
        return org_id

    user_id = None
    if hasattr(user, "user_id") and getattr(user, "user_id", None) is not None:
        user_id = user.user_id
    elif hasattr(user, "id"):
        user_id = user.id
    elif isinstance(user, dict):
        user_id = user.get("id") or user.get("sub")

    if not user_id:
        raise HTTPException(
            status_code=401,
            detail="Cannot resolve user id for organization lookup",
        )

    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        from app.features.auth.store_access import active_org_id

        org_raw = active_org_id(profile, db)
        if org_raw is None:
            raise HTTPException(
                status_code=400,
                detail="User has no organization",
            )
        # DetachedInstanceError: read ORM column inside session; return a plain UUID only.
        return org_raw if isinstance(org_raw, UUID) else UUID(str(org_raw))


# ============================================================================
# REQUEST/RESPONSE MODELS
# ============================================================================


class UpdateConnectionSettingsRequest(BaseModel):
    """Request model for updating connection settings"""

    auto_sync_enabled: Optional[bool] = None
    sync_frequency: Optional[str] = None
    sync_timeline_days: Optional[int] = Field(
        None,
        ge=7,
        le=730,
        description="How many days of deal history to pull on sync",
    )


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


@router.post("/integration-requests", response_model=MessageResponse)
def submit_integration_request(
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

    err = send_integration_request_email(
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
            settings_update.sync_timeline_days,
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


@router.get("/connections/{provider}/preview", response_model=CRMPreviewResponse)
async def preview_connection(
    provider: str,
    user=Depends(get_current_user),
):
    """Sample deals and objection signals available from a connected CRM."""
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)

    connection = await engine.get_connection(org_id, provider)
    if not connection or connection.status == ConnectionStatus.DISCONNECTED:
        raise HTTPException(status_code=400, detail="Connect this CRM before previewing data")

    try:
        return await engine.preview_connection(org_id, provider)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error("CRM preview failed: %s", e)
        raise HTTPException(status_code=502, detail="Could not load CRM preview")


@router.post("/enrichment/start", response_model=MessageResponse)
def start_crm_enrichment(
    body: CrmEnrichmentStartRequest,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    """Pull closed-lost deals and extract objections into Company Information."""
    org_id = get_organization_id(user)

    with get_db_session() as db:
        conn = (
            db.query(CRMConnection)
            .filter(
                CRMConnection.organization_id == org_id,
                CRMConnection.status == "connected",
                CRMConnection.provider.in_(("hubspot", "salesforce")),
            )
            .first()
        )
        if not conn or not conn.credentials_encrypted:
            raise HTTPException(
                status_code=400,
                detail="Connect HubSpot or Salesforce to analyze deal objections",
            )

    from app.features.hatch_ai.deep_enrichment import (
        merge_crm_enrichment_org_settings,
        run_admin_crm_enrichment_job,
    )

    ts = datetime.now(timezone.utc).isoformat()
    merge_crm_enrichment_org_settings(
        org_id,
        {
            "status": "pending",
            "timeline_days": body.timeline_days,
            "started_at": ts,
            "updated_at": ts,
            "deals_analyzed": 0,
            "objections_found": 0,
            "win_rate": 0.0,
            "error": None,
        },
    )
    background_tasks.add_task(run_admin_crm_enrichment_job, org_id, body.timeline_days)
    return MessageResponse(message="CRM enrichment started")


@router.get("/enrichment/status", response_model=CrmEnrichmentStatusResponse)
def get_crm_enrichment_status(
    user=Depends(get_current_user),
):
    """Status of CRM deal enrichment for the organization."""
    from app.features.hatch_ai.deep_enrichment import get_crm_enrichment_status_for_admin

    org_id = get_organization_id(user)
    data = get_crm_enrichment_status_for_admin(org_id)
    return CrmEnrichmentStatusResponse(**data)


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
def sync_deals(
    provider: str,
    timeline_days: int = Query(90, ge=7, le=730, description="Deal history window in days"),
    user=Depends(get_current_user),
):
    """
    Pull deals and objections from the CRM into Company Information (SSE stream).

    Does not sync contacts/leads. HubSpot and Salesforce only.
    """
    if provider not in get_provider_ids():
        raise HTTPException(status_code=400, detail=f"Unknown provider: {provider}")

    engine = get_engine()
    org_id = get_organization_id(user)

    async def event_generator():
        """Generate SSE events for sync progress."""
        try:
            async for event in engine.sync_deals(org_id, provider, timeline_days=timeline_days):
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
