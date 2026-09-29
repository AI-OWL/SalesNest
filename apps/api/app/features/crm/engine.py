"""
CRM Engine

Business logic coordinator for CRM integrations.
Handles OAuth flows, sync operations, and lead management.
"""

import logging
import secrets
from datetime import datetime
from typing import Any, AsyncGenerator, Dict, List, Optional
from uuid import UUID

from .data import CRMData
from .deal_enrichment import pull_deals_for_org
from .dto import (
    ConnectionStatus,
    CRMConnectionListResponse,
    CRMConnectionResponse,
    CRMPreviewDealSample,
    CRMPreviewResponse,
    CRMProvidersResponse,
    OAuthURLResponse,
    SyncProgressEvent,
    SyncStatus,
    SyncStatusResponse,
)
from .providers import get_provider, get_provider_ids, list_providers
from .providers.base import AuthType, CRMAuthError, CRMCredentials, CRMProvider, CRMProviderError

logger = logging.getLogger(__name__)


class CRMEngine:
    """
    CRM integration engine.

    Coordinates OAuth flows, sync operations, and lead management
    across all CRM providers.
    """

    def __init__(self):
        self.data = CRMData()
        # Store OAuth state tokens temporarily (in production, use Redis/cache)
        self._oauth_states: Dict[str, Dict[str, Any]] = {}

    # =========================================================================
    # Provider Discovery
    # =========================================================================

    async def list_providers(self) -> CRMProvidersResponse:
        """
        List all available CRM providers.

        Returns:
            CRMProvidersResponse with provider metadata
        """
        providers = list_providers()
        return CRMProvidersResponse(providers=providers)

    # =========================================================================
    # Connection Management
    # =========================================================================

    async def list_connections(
        self,
        organization_id: UUID,
    ) -> CRMConnectionListResponse:
        """
        List all CRM connections for an organization.

        Args:
            organization_id: Organization UUID

        Returns:
            CRMConnectionListResponse with all connections
        """
        # data.get_connections already returns CRMConnectionResponse DTOs
        connections = await self.data.get_connections(organization_id)
        return CRMConnectionListResponse(connections=connections)

    async def get_connection(
        self,
        organization_id: UUID,
        provider: str,
    ) -> Optional[CRMConnectionResponse]:
        """
        Get a specific CRM connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID

        Returns:
            CRMConnectionResponse or None
        """
        # data.get_connection already returns CRMConnectionResponse DTO
        return await self.data.get_connection(organization_id, provider)

    async def update_connection_settings(
        self,
        organization_id: UUID,
        provider: str,
        auto_sync_enabled: Optional[bool],
        sync_frequency: Optional[str],
        sync_timeline_days: Optional[int] = None,
    ) -> Optional[CRMConnectionResponse]:
        """
        Update connection settings (auto-sync, frequency, deal history window, etc.)

        Args:
            organization_id: Organization UUID
            provider: Provider ID
            auto_sync_enabled: Enable/disable automatic sync
            sync_frequency: Sync frequency string (e.g., "Every 1 hour")
            sync_timeline_days: Days of deal history to pull on sync (7–730)

        Returns:
            Updated CRMConnectionResponse or None if not found
        """
        return await self.data.update_connection_settings(
            organization_id,
            provider,
            auto_sync_enabled,
            sync_frequency,
            sync_timeline_days,
        )

    async def get_sync_timeline_days(self, organization_id: UUID, provider: str) -> int:
        """Resolved deal-history window for sync (connection setting or default 90)."""
        connection = await self.data.get_connection(organization_id, provider)
        if connection and connection.sync_timeline_days:
            return int(connection.sync_timeline_days)
        return 90

    async def disconnect(
        self,
        organization_id: UUID,
        provider: str,
    ) -> bool:
        """
        Disconnect a CRM integration.

        Args:
            organization_id: Organization UUID
            provider: Provider ID

        Returns:
            True if disconnected, False if not found
        """
        return await self.data.delete_connection(organization_id, provider)

    # =========================================================================
    # OAuth Flow
    # =========================================================================

    async def get_oauth_url(
        self,
        organization_id: UUID,
        provider_id: str,
        redirect_uri: str,
    ) -> OAuthURLResponse:
        """
        Get OAuth authorization URL for a provider.

        Args:
            organization_id: Organization UUID
            provider_id: Provider ID
            redirect_uri: Callback URL

        Returns:
            OAuthURLResponse with URL and state

        Raises:
            ValueError if provider not found or doesn't support OAuth
        """
        provider = get_provider(provider_id)
        if not provider:
            raise ValueError(f"Unknown provider: {provider_id}")

        if provider.auth_type != AuthType.OAUTH2:
            raise ValueError(f"{provider.name} does not use OAuth authentication")

        # Generate CSRF state token
        state = secrets.token_urlsafe(32)

        # Store state for validation (with org context)
        self._oauth_states[state] = {
            "organization_id": str(organization_id),
            "provider": provider_id,
            "created_at": datetime.utcnow().isoformat(),
        }

        url = provider.get_oauth_url(state, redirect_uri)
        return OAuthURLResponse(url=url, state=state)

    async def handle_oauth_callback(
        self,
        provider_id: str,
        code: str,
        state: str,
        redirect_uri: str,
    ) -> CRMConnectionResponse:
        """
        Handle OAuth callback and exchange code for tokens.

        Args:
            provider_id: Provider ID
            code: Authorization code
            state: CSRF state token (may contain PKCE code_verifier as state|verifier)
            redirect_uri: Same redirect_uri used in authorization

        Returns:
            CRMConnectionResponse for the new connection

        Raises:
            ValueError for invalid state or provider
            CRMAuthError for token exchange failures
        """
        # Parse state - may contain PKCE code_verifier (format: original_state|code_verifier)
        code_verifier = None
        original_state = state
        if "|" in state:
            parts = state.split("|", 1)
            original_state = parts[0]
            code_verifier = parts[1]

        # Validate state token
        state_data = self._oauth_states.pop(original_state, None)
        if not state_data:
            raise ValueError("Invalid or expired OAuth state")

        if state_data["provider"] != provider_id:
            raise ValueError("Provider mismatch in OAuth state")

        organization_id = UUID(state_data["organization_id"])

        # Get provider
        provider = get_provider(provider_id)
        if not provider:
            raise ValueError(f"Unknown provider: {provider_id}")

        # Exchange code for tokens (pass code_verifier for PKCE if present)
        if code_verifier and hasattr(provider, "exchange_code"):
            # Check if provider's exchange_code accepts code_verifier
            import inspect

            sig = inspect.signature(provider.exchange_code)
            if "code_verifier" in sig.parameters:
                credentials = await provider.exchange_code(code, redirect_uri, code_verifier)
            else:
                credentials = await provider.exchange_code(code, redirect_uri)
        else:
            credentials = await provider.exchange_code(code, redirect_uri)

        # Check if connection already exists
        existing = await self.data.get_connection(organization_id, provider_id)
        if existing:
            connection = await self.data.update_credentials(
                organization_id, provider_id, credentials
            )
        else:
            connection = await self.data.create_connection(
                organization_id, provider_id, credentials
            )

        await self._bridge_to_workspace(organization_id, provider_id, credentials)
        return connection

    # =========================================================================
    # API Key Connection
    # =========================================================================

    async def connect_with_api_key(
        self,
        organization_id: UUID,
        provider_id: str,
        api_key: str,
    ) -> CRMConnectionResponse:
        """
        Connect to a CRM using API key authentication.

        Args:
            organization_id: Organization UUID
            provider_id: Provider ID (e.g., 'followupboss')
            api_key: API key

        Returns:
            CRMConnectionResponse for the new connection

        Raises:
            ValueError for invalid provider or API key
        """
        provider = get_provider(provider_id)
        if not provider:
            raise ValueError(f"Unknown provider: {provider_id}")

        if provider.auth_type != AuthType.API_KEY:
            raise ValueError(f"{provider.name} does not use API key authentication")

        # Create credentials with API key
        credentials = CRMCredentials(api_key=api_key)

        # Validate credentials
        is_valid = await provider.validate_credentials(credentials)
        if not is_valid:
            raise ValueError("Invalid API key")

        # Check if connection already exists
        existing = await self.data.get_connection(organization_id, provider_id)
        if existing:
            connection = await self.data.update_credentials(
                organization_id, provider_id, credentials
            )
        else:
            connection = await self.data.create_connection(
                organization_id, provider_id, credentials
            )

        await self._bridge_to_workspace(organization_id, provider_id, credentials)
        return connection

    # =========================================================================
    # Sync Operations
    # =========================================================================

    async def preview_connection(
        self,
        organization_id: UUID,
        provider_id: str,
        deal_limit: int = 8,
        timeline_days: int = 90,
    ) -> CRMPreviewResponse:
        """
        Sample deals and lost-deal objections available from a connected CRM.
        """
        credentials = await self.data.get_credentials(organization_id, provider_id)
        if not credentials:
            raise ValueError("CRM is not connected")

        if provider_id not in get_provider_ids():
            raise ValueError(f"Unknown provider: {provider_id}")

        supports_deal_sync = provider_id in ("hubspot", "salesforce")
        if not supports_deal_sync:
            return CRMPreviewResponse(
                provider=provider_id,
                deals_sample=[],
                deals_total_estimate=0,
                supports_deal_sync=False,
            )

        deals = await pull_deals_for_org(organization_id, timeline_days=timeline_days)
        lost = [d for d in deals if d.outcome == "lost"]
        won = [d for d in deals if d.outcome == "won"]
        open_d = [d for d in deals if d.outcome == "open"]

        samples: List[CRMPreviewDealSample] = []
        for deal in deals[:deal_limit]:
            samples.append(
                CRMPreviewDealSample(
                    name=deal.name,
                    stage=deal.stage,
                    outcome=deal.outcome,
                    amount=deal.amount,
                    lost_reason=deal.lost_reason,
                )
            )

        objection_previews: List[str] = []
        seen: set[str] = set()
        for deal in lost:
            reason = (deal.lost_reason or "").strip()
            if not reason or reason in seen:
                continue
            seen.add(reason)
            objection_previews.append(reason)
            if len(objection_previews) >= 8:
                break

        return CRMPreviewResponse(
            provider=provider_id,
            deals_sample=samples,
            deals_total_estimate=len(deals),
            lost_deals_count=len(lost),
            won_deals_count=len(won),
            open_deals_count=len(open_d),
            objection_previews=objection_previews,
            supports_deal_sync=True,
        )

    async def get_sync_status(
        self,
        organization_id: UUID,
        provider: str,
    ) -> SyncStatusResponse:
        """
        Get sync status for a connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID

        Returns:
            SyncStatusResponse
        """
        connection = await self.data.get_connection(organization_id, provider)
        if not connection:
            return SyncStatusResponse(
                status=ConnectionStatus.DISCONNECTED,
                is_syncing=False,
            )

        return SyncStatusResponse(
            status=ConnectionStatus(connection.status),
            last_sync_at=connection.last_sync_at,
            last_sync_status=(
                SyncStatus(connection.last_sync_status) if connection.last_sync_status else None
            ),
            last_sync_leads_count=connection.last_sync_leads_count or 0,
            last_sync_deals_count=connection.last_sync_deals_count or 0,
            last_sync_objections_count=connection.last_sync_objections_count or 0,
            last_sync_error=connection.last_sync_error,
            is_syncing=connection.status == "syncing",
        )

    async def sync_deals(
        self,
        organization_id: UUID,
        provider_id: str,
        timeline_days: int = 90,
    ) -> AsyncGenerator[SyncProgressEvent, None]:
        """
        Pull deals from CRM, extract objections, and merge into Company Information.

        HubSpot and Salesforce only. Does not sync contacts/leads.
        """
        if provider_id not in ("hubspot", "salesforce"):
            yield SyncProgressEvent(
                type="error",
                message=(
                    "Deal and objection sync is available for HubSpot and Salesforce. "
                    "Connect one of those CRMs to analyze your pipeline."
                ),
            )
            return

        credentials = await self.data.get_credentials(organization_id, provider_id)
        if not credentials:
            yield SyncProgressEvent(
                type="error",
                message="No credentials found. Please connect the CRM first.",
            )
            return

        await self.data.update_deal_sync_metadata(organization_id, provider_id, status="syncing")

        try:
            yield SyncProgressEvent(
                type="start",
                message=f"Pulling deals from the last {timeline_days} days…",
            )

            deals = await pull_deals_for_org(organization_id, timeline_days=timeline_days)
            if not deals:
                await self.data.update_deal_sync_metadata(
                    organization_id,
                    provider_id,
                    status="connected",
                    sync_status="failed",
                    deals_count=0,
                    objections_count=0,
                    error="No deals found in the selected time window.",
                )
                yield SyncProgressEvent(
                    type="error",
                    message="No deals found in your CRM for this time window.",
                )
                return

            lost = [d for d in deals if d.outcome == "lost"]
            yield SyncProgressEvent(
                type="progress",
                message=f"Found {len(deals)} deals ({len(lost)} closed-lost). Analyzing objections…",
                deals_fetched=len(deals),
                deals_total=len(deals),
                lost_deals_count=len(lost),
            )

            from app.features.hatch_ai.deep_enrichment import (
                apply_crm_enrichment_to_org,
                crm_agent,
                merge_crm_enrichment_org_settings,
            )

            ts = datetime.utcnow().isoformat()
            merge_crm_enrichment_org_settings(
                organization_id,
                {
                    "status": "pending",
                    "timeline_days": timeline_days,
                    "started_at": ts,
                    "updated_at": ts,
                    "deals_analyzed": len(deals),
                    "objections_found": 0,
                    "win_rate": 0.0,
                    "error": None,
                },
            )

            result = await crm_agent(organization_id, timeline_days=timeline_days)
            if not result.success or not result.fields:
                err = (result.error or "Could not extract objections from deals")[:500]
                await self.data.update_deal_sync_metadata(
                    organization_id,
                    provider_id,
                    status="error",
                    sync_status="failed",
                    deals_count=len(deals),
                    objections_count=0,
                    error=err,
                )
                merge_crm_enrichment_org_settings(
                    organization_id,
                    {
                        "status": "failed",
                        "timeline_days": timeline_days,
                        "updated_at": datetime.utcnow().isoformat(),
                        "error": err,
                    },
                )
                yield SyncProgressEvent(type="error", message=err)
                return

            apply_crm_enrichment_to_org(organization_id, result.fields, timeline_days)
            objections = result.fields.get("crm_objections") or []
            objections_count = len(objections) if isinstance(objections, list) else 0

            merge_crm_enrichment_org_settings(
                organization_id,
                {
                    "status": "complete",
                    "timeline_days": timeline_days,
                    "deals_analyzed": int(result.fields.get("deals_analyzed", len(deals))),
                    "objections_found": objections_count,
                    "win_rate": float(result.fields.get("win_rate", 0.0)),
                    "updated_at": datetime.utcnow().isoformat(),
                    "error": None,
                },
            )

            await self.data.update_deal_sync_metadata(
                organization_id,
                provider_id,
                status="connected",
                sync_status="success",
                deals_count=len(deals),
                objections_count=objections_count,
            )

            yield SyncProgressEvent(
                type="complete",
                message=(
                    f"Synced {len(deals)} deals · {objections_count} objections "
                    f"added to Company Information"
                ),
                deals_fetched=len(deals),
                deals_total=len(deals),
                objections_found=objections_count,
                lost_deals_count=len(lost),
            )

        except CRMProviderError as e:
            logger.error("CRM deal sync error: %s", e)
            await self.data.update_deal_sync_metadata(
                organization_id,
                provider_id,
                status="error",
                sync_status="failed",
                error=str(e),
            )
            yield SyncProgressEvent(type="error", message=str(e))

        except Exception as e:
            logger.error("Unexpected CRM deal sync error: %s", e, exc_info=True)
            await self.data.update_deal_sync_metadata(
                organization_id,
                provider_id,
                status="error",
                sync_status="failed",
                error="An unexpected error occurred",
            )
            yield SyncProgressEvent(
                type="error",
                message="An unexpected error occurred during deal sync",
            )

    async def sync_leads(
        self,
        organization_id: UUID,
        user_id: UUID,
        provider_id: str,
        limit: Optional[int] = None,
    ) -> AsyncGenerator[SyncProgressEvent, None]:
        """
        Sync leads from a CRM provider.

        Yields progress events as leads are fetched and processed.

        Args:
            organization_id: Organization UUID
            user_id: User UUID (for lead ownership)
            provider_id: Provider ID
            limit: Maximum leads to sync (None for all)

        Yields:
            SyncProgressEvent objects for SSE streaming
        """
        # Get provider
        provider = get_provider(provider_id)
        if not provider:
            yield SyncProgressEvent(
                type="error",
                message=f"Unknown provider: {provider_id}",
            )
            return

        # Get credentials
        credentials = await self.data.get_credentials(organization_id, provider_id)
        if not credentials:
            yield SyncProgressEvent(
                type="error",
                message="No credentials found. Please connect the CRM first.",
            )
            return

        # Update status to syncing
        await self.data.update_sync_status(organization_id, provider_id, status="syncing")

        try:
            # Track stats
            created = 0
            updated = 0
            skipped = 0
            total_fetched = 0
            errors = []

            yield SyncProgressEvent(
                type="start",
                message=f"Starting {provider.name} sync...",
            )

            # Fetch contacts from provider
            async for event in provider.fetch_contacts(credentials, limit=limit):
                if event.event_type == "error":
                    yield SyncProgressEvent(
                        type="error",
                        message=event.message,
                    )
                    await self.data.update_sync_status(
                        organization_id,
                        provider_id,
                        status="error",
                        sync_status="failed",
                        error=event.message,
                    )
                    return

                if event.event_type == "contact" and event.contact:
                    total_fetched += 1

                    # Map contact to lead data
                    lead_data = provider.map_to_lead(event.contact)

                    # Check for existing lead (returns UUID or None)
                    existing_lead_id = await self.data.find_lead_by_source(
                        user_id, lead_data["source"], lead_data["source_id"]
                    )

                    if existing_lead_id:
                        # Update existing lead
                        await self.data.update_lead(existing_lead_id, lead_data)
                        updated += 1
                    else:
                        # Create new lead
                        await self.data.create_lead(user_id, organization_id, lead_data)
                        created += 1

                    # Yield progress
                    yield SyncProgressEvent(
                        type="progress",
                        message=f"Processed: {event.contact.full_name}",
                        contacts_fetched=total_fetched,
                        contacts_total=event.contacts_total,
                        contacts_created=created,
                        contacts_updated=updated,
                        contacts_skipped=skipped,
                    )

                elif event.event_type == "progress":
                    yield SyncProgressEvent(
                        type="progress",
                        message=event.message,
                        contacts_fetched=total_fetched,
                        contacts_created=created,
                        contacts_updated=updated,
                    )

                elif event.event_type == "complete":
                    # Final success event
                    sync_status = "success" if not errors else "partial"

                    await self.data.update_sync_status(
                        organization_id,
                        provider_id,
                        status="connected",
                        sync_status=sync_status,
                        leads_count=created + updated,
                    )

                    yield SyncProgressEvent(
                        type="complete",
                        message=f"Sync complete: {created} created, {updated} updated",
                        contacts_fetched=total_fetched,
                        contacts_created=created,
                        contacts_updated=updated,
                        contacts_skipped=skipped,
                    )
                    return

        except CRMProviderError as e:
            logger.error(f"CRM sync error: {e}")
            await self.data.update_sync_status(
                organization_id,
                provider_id,
                status="error",
                sync_status="failed",
                error=str(e),
            )
            yield SyncProgressEvent(
                type="error",
                message=str(e),
            )

        except Exception as e:
            logger.error(f"Unexpected sync error: {e}")
            await self.data.update_sync_status(
                organization_id,
                provider_id,
                status="error",
                sync_status="failed",
                error="An unexpected error occurred",
            )
            yield SyncProgressEvent(
                type="error",
                message="An unexpected error occurred during sync",
            )

    # =========================================================================
    # Credential Refresh
    # =========================================================================

    async def refresh_credentials(
        self,
        organization_id: UUID,
        provider_id: str,
    ) -> bool:
        """
        Refresh OAuth credentials for a connection.

        Args:
            organization_id: Organization UUID
            provider_id: Provider ID

        Returns:
            True if refreshed successfully
        """
        provider = get_provider(provider_id)
        if not provider or provider.auth_type != AuthType.OAUTH2:
            return False

        credentials = await self.data.get_credentials(organization_id, provider_id)
        if not credentials:
            return False

        try:
            new_credentials = await provider.refresh_tokens(credentials)
            await self.data.update_credentials(organization_id, provider_id, new_credentials)
            return True
        except CRMAuthError:
            # Mark connection as error
            await self.data.update_sync_status(
                organization_id,
                provider_id,
                status="error",
                error="Token refresh failed. Please reconnect.",
            )
            return False

    async def _bridge_to_workspace(
        self,
        organization_id: UUID,
        provider_id: str,
        credentials: CRMCredentials,
    ) -> None:
        try:
            from app.features.workspace.crm_bridge import mirror_crm_to_workspace_pipeline

            await mirror_crm_to_workspace_pipeline(
                organization_id=organization_id,
                provider=provider_id,
                credentials=credentials,
            )
        except Exception:
            logger.exception(
                "Failed to mirror CRM connection to workspace pipeline org=%s provider=%s",
                organization_id,
                provider_id,
            )
