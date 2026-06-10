"""
HubSpot CRM Provider

OAuth 2.0 authentication with Contacts API v3.
MODIFIED: Using requests library for OAuth token exchange (better network handling)
"""

import logging
from datetime import datetime, timedelta
from typing import Any, AsyncGenerator, Dict, Optional
from urllib.parse import urlencode

import httpx
import requests

from app.config import settings

from .base import (
    AuthType,
    CRMAuthError,
    CRMContact,
    CRMCredentials,
    CRMProvider,
    CRMProviderError,
    CRMRateLimitError,
    SyncProgressEvent,
)

logger = logging.getLogger(__name__)


class HubSpotProvider(CRMProvider):
    """
    HubSpot CRM integration.

    Uses OAuth 2.0 for authentication and Contacts API v3 for fetching contacts.
    """

    # API endpoints
    AUTH_URL = "https://app.hubspot.com/oauth/authorize"
    TOKEN_URL = "https://api.hubapi.com/oauth/v1/token"
    CONTACTS_URL = "https://api.hubapi.com/crm/v3/objects/contacts"

    # OAuth scopes needed
    SCOPES = ["crm.objects.contacts.read", "crm.objects.deals.read"]

    # Contact properties to fetch
    CONTACT_PROPERTIES = [
        "firstname",
        "lastname",
        "email",
        "phone",
        "company",
        "jobtitle",
        "hs_linkedin_url",
        "lifecyclestage",
    ]

    @property
    def name(self) -> str:
        return "HubSpot"

    @property
    def provider_id(self) -> str:
        return "hubspot"

    @property
    def auth_type(self) -> AuthType:
        return AuthType.OAUTH2

    @property
    def description(self) -> str:
        return "Pull deals, objections, and pipeline intelligence from HubSpot"

    def is_configured(self) -> bool:
        """Check if HubSpot OAuth is configured."""
        return bool(settings.HUBSPOT_CLIENT_ID and settings.HUBSPOT_CLIENT_SECRET)

    def get_oauth_url(self, state: str, redirect_uri: str) -> Optional[str]:
        """
        Get HubSpot OAuth authorization URL.

        Args:
            state: CSRF protection state parameter
            redirect_uri: Callback URL after authorization

        Returns:
            Authorization URL for redirect
        """
        if not self.is_configured():
            raise CRMProviderError(self.name, "HubSpot OAuth not configured")

        params = {
            "client_id": settings.HUBSPOT_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "scope": " ".join(self.SCOPES),
            "state": state,
        }
        return f"{self.AUTH_URL}?{urlencode(params)}"

    async def exchange_code(self, code: str, redirect_uri: str) -> CRMCredentials:
        """
        Exchange authorization code for OAuth tokens.
         MODIFIED: Using requests library instead of httpx for better network handling

        Args:
            code: Authorization code from OAuth callback
            redirect_uri: Same redirect_uri used in authorization

        Returns:
            CRMCredentials with access and refresh tokens
        """
        if not self.is_configured():
            raise CRMProviderError(self.name, "HubSpot OAuth not configured")

        try:
            logger.info("🔐 [HubSpot] Starting token exchange...")
            logger.info(f"🔐 [HubSpot] Redirect URI: {redirect_uri}")

            # USE requests instead of httpx for better network handling
            response = requests.post(
                self.TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "client_id": settings.HUBSPOT_CLIENT_ID,
                    "client_secret": settings.HUBSPOT_CLIENT_SECRET,
                    "redirect_uri": redirect_uri,
                    "code": code,
                },
                timeout=90,  # 90 second timeout
            )

            logger.info(f" [HubSpot] Response status: {response.status_code}")

            if response.status_code != 200:
                error_text = response.text
                logger.error(f" [HubSpot] Token exchange failed: {error_text}")
                raise CRMAuthError(
                    self.name,
                    f"Token exchange failed: {response.status_code}",
                    status_code=response.status_code,
                )

            data = response.json()
            logger.info("[HubSpot] Tokens received successfully")

            return CRMCredentials(
                access_token=data["access_token"],
                refresh_token=data["refresh_token"],
                expires_at=datetime.utcnow() + timedelta(seconds=data["expires_in"]),
            )

        except requests.exceptions.Timeout:
            logger.error("[HubSpot] Request timed out after 90 seconds")
            raise CRMAuthError(
                self.name,
                "Connection to HubSpot timed out. Please check your network connection.",
            )
        except requests.exceptions.RequestException as e:
            logger.error(f" [HubSpot] Network error: {str(e)}")
            raise CRMAuthError(
                self.name,
                f"Network error during token exchange: {str(e)}",
            )
        except Exception as e:
            logger.error(f" [HubSpot] Unexpected error: {str(e)}")
            raise CRMAuthError(
                self.name,
                f"Token exchange failed: {str(e)}",
            )

    async def refresh_tokens(self, credentials: CRMCredentials) -> CRMCredentials:
        """
        Refresh OAuth tokens if expired.
         MODIFIED: Using requests library instead of httpx

        Args:
            credentials: Current credentials with refresh_token

        Returns:
            Updated credentials with new access_token
        """
        if not credentials.is_expired():
            return credentials

        if not credentials.refresh_token:
            raise CRMAuthError(self.name, "No refresh token available")

        try:
            #  USE requests instead of httpx
            response = requests.post(
                self.TOKEN_URL,
                data={
                    "grant_type": "refresh_token",
                    "client_id": settings.HUBSPOT_CLIENT_ID,
                    "client_secret": settings.HUBSPOT_CLIENT_SECRET,
                    "refresh_token": credentials.refresh_token,
                },
                timeout=90,
            )

            if response.status_code != 200:
                logger.error(f"HubSpot token refresh failed: {response.text}")
                raise CRMAuthError(
                    self.name,
                    "Token refresh failed",
                    status_code=response.status_code,
                )

            data = response.json()

            return CRMCredentials(
                access_token=data["access_token"],
                refresh_token=data.get("refresh_token", credentials.refresh_token),
                expires_at=datetime.utcnow() + timedelta(seconds=data["expires_in"]),
            )

        except requests.exceptions.Timeout:
            raise CRMAuthError(self.name, "Token refresh timed out")
        except Exception as e:
            raise CRMAuthError(self.name, f"Token refresh failed: {str(e)}")

    async def validate_credentials(self, credentials: CRMCredentials) -> bool:
        """
        Validate credentials by making a test API call.
         MODIFIED: Using requests library instead of httpx

        Args:
            credentials: Credentials to validate

        Returns:
            True if credentials are valid
        """
        try:
            #  USE requests instead of httpx
            response = requests.get(
                self.CONTACTS_URL,
                params={"limit": 1},
                headers={"Authorization": f"Bearer {credentials.access_token}"},
                timeout=60,
            )
            return response.status_code == 200
        except Exception as e:
            logger.error(f"HubSpot credential validation failed: {e}")
            return False

    async def fetch_contacts(
        self,
        credentials: CRMCredentials,
        limit: Optional[int] = None,
        after_cursor: Optional[str] = None,
    ) -> AsyncGenerator[SyncProgressEvent, None]:
        """
        Fetch contacts from HubSpot with pagination.

        Yields progress events as contacts are fetched.

        Args:
            credentials: Valid HubSpot OAuth credentials
            limit: Maximum number of contacts to fetch (None for all)
            after_cursor: Pagination cursor for incremental sync

        Yields:
            SyncProgressEvent objects for streaming progress
        """
        # Ensure fresh tokens
        credentials = await self.ensure_fresh_credentials(credentials)

        yield SyncProgressEvent(
            event_type="start",
            message="Starting HubSpot sync",
        )

        fetched = 0
        page = 0
        cursor = after_cursor

        async with httpx.AsyncClient(timeout=60.0) as client:
            while True:
                # Build request params
                params = {
                    "limit": min(100, limit - fetched if limit else 100),
                    "properties": ",".join(self.CONTACT_PROPERTIES),
                }
                if cursor:
                    params["after"] = cursor

                # Make API request
                response = await client.get(
                    self.CONTACTS_URL,
                    params=params,
                    headers={"Authorization": f"Bearer {credentials.access_token}"},
                )

                # Handle rate limiting
                if response.status_code == 429:
                    yield SyncProgressEvent(
                        event_type="error",
                        message="Rate limit exceeded. Please try again later.",
                    )
                    return

                if response.status_code != 200:
                    yield SyncProgressEvent(
                        event_type="error",
                        message=f"API error: {response.status_code}",
                    )
                    return

                data = response.json()
                results = data.get("results", [])

                # Process contacts
                for item in results:
                    props = item.get("properties", {})
                    contact = CRMContact(
                        source_id=item["id"],
                        first_name=props.get("firstname"),
                        last_name=props.get("lastname"),
                        email=props.get("email"),
                        phone=props.get("phone"),
                        company_name=props.get("company"),
                        job_title=props.get("jobtitle"),
                        linkedin_url=props.get("hs_linkedin_url"),
                        lifecycle_stage=props.get("lifecyclestage"),
                        raw_data=item,
                    )
                    fetched += 1

                    yield SyncProgressEvent(
                        event_type="contact",
                        contacts_fetched=fetched,
                        current_page=page,
                        message=f"Fetched: {contact.full_name}",
                        contact=contact,
                    )

                # Check pagination
                paging = data.get("paging", {})
                next_link = paging.get("next", {})
                cursor = next_link.get("after")

                if not cursor or (limit and fetched >= limit):
                    break

                page += 1

                yield SyncProgressEvent(
                    event_type="progress",
                    contacts_fetched=fetched,
                    current_page=page,
                    message=f"Fetching page {page + 1}...",
                )

        yield SyncProgressEvent(
            event_type="complete",
            contacts_fetched=fetched,
            message=f"Sync complete: {fetched} contacts",
        )

    def map_to_lead(
        self,
        contact: CRMContact,
        field_mapping: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """
        Map HubSpot contact to Lead model fields.

        Args:
            contact: Normalized CRM contact
            field_mapping: Optional custom field mappings

        Returns:
            Dictionary of Lead model fields
        """
        return {
            "first_name": contact.first_name,
            "last_name": contact.last_name,
            "email": contact.email,
            "phone": contact.phone,
            "company_name": contact.company_name,
            "job_title": contact.job_title,
            "linkedin_url": contact.linkedin_url,
            "source": "hubspot",
            "source_id": contact.source_id,
        }
