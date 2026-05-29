"""
Salesforce CRM Provider

OAuth 2.0 authentication via Connected App with SOQL queries.
Implements PKCE (Proof Key for Code Exchange) for enhanced security.
"""

import base64
import hashlib
import logging
import secrets
from datetime import datetime, timedelta
from typing import Any, AsyncGenerator, Dict, Optional, Tuple
from urllib.parse import urlencode

import httpx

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


class SalesforceProvider(CRMProvider):
    """
    Salesforce CRM integration.

    Uses OAuth 2.0 via Connected App and SOQL queries for Lead object.
    """

    # API endpoints
    AUTH_URL = "https://login.salesforce.com/services/oauth2/authorize"
    TOKEN_URL = "https://login.salesforce.com/services/oauth2/token"
    API_VERSION = "v59.0"

    # Lead fields to fetch via SOQL
    LEAD_FIELDS = [
        "Id",
        "FirstName",
        "LastName",
        "Email",
        "Phone",
        "Company",
        "Title",
        "Website",
        "Status",
        "LeadSource",
    ]

    @property
    def name(self) -> str:
        return "Salesforce"

    @property
    def provider_id(self) -> str:
        return "salesforce"

    @property
    def auth_type(self) -> AuthType:
        return AuthType.OAUTH2

    @property
    def description(self) -> str:
        return "Pull opportunities, objections, and pipeline intelligence from Salesforce"

    def is_configured(self) -> bool:
        """Check if Salesforce OAuth is configured."""
        return bool(settings.SALESFORCE_CLIENT_ID and settings.SALESFORCE_CLIENT_SECRET)

    @staticmethod
    def _generate_pkce() -> Tuple[str, str]:
        """
        Generate PKCE code verifier and challenge.

        Returns:
            Tuple of (code_verifier, code_challenge)
        """
        # Generate a random code verifier (43-128 characters)
        code_verifier = secrets.token_urlsafe(32)

        # Create code challenge using S256 method
        code_challenge = (
            base64.urlsafe_b64encode(hashlib.sha256(code_verifier.encode()).digest())
            .decode()
            .rstrip("=")
        )

        return code_verifier, code_challenge

    def get_oauth_url(self, state: str, redirect_uri: str) -> Optional[str]:
        """
        Get Salesforce OAuth authorization URL with PKCE.

        Args:
            state: CSRF protection state parameter
            redirect_uri: Callback URL after authorization

        Returns:
            Authorization URL for redirect
        """
        if not self.is_configured():
            raise CRMProviderError(self.name, "Salesforce OAuth not configured")

        # Generate PKCE codes
        code_verifier, code_challenge = self._generate_pkce()

        # Store code_verifier in state (will be parsed back in exchange_code)
        # Format: original_state|code_verifier
        combined_state = f"{state}|{code_verifier}"

        params = {
            "response_type": "code",
            "client_id": settings.SALESFORCE_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "state": combined_state,
            "scope": "api refresh_token",
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
        return f"{self.AUTH_URL}?{urlencode(params)}"

    async def exchange_code(
        self, code: str, redirect_uri: str, code_verifier: Optional[str] = None
    ) -> CRMCredentials:
        """
        Exchange authorization code for OAuth tokens.

        Args:
            code: Authorization code from OAuth callback
            redirect_uri: Same redirect_uri used in authorization
            code_verifier: PKCE code verifier (required for Salesforce)

        Returns:
            CRMCredentials with tokens and instance_url
        """
        if not self.is_configured():
            raise CRMProviderError(self.name, "Salesforce OAuth not configured")

        request_data = {
            "grant_type": "authorization_code",
            "client_id": settings.SALESFORCE_CLIENT_ID,
            "client_secret": settings.SALESFORCE_CLIENT_SECRET,
            "redirect_uri": redirect_uri,
            "code": code,
        }

        # Add PKCE code verifier if provided
        if code_verifier:
            request_data["code_verifier"] = code_verifier

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                self.TOKEN_URL,
                data=request_data,
            )

            if response.status_code != 200:
                logger.error(f"Salesforce token exchange failed: {response.text}")
                raise CRMAuthError(
                    self.name,
                    f"Token exchange failed: {response.status_code}",
                    status_code=response.status_code,
                )

            data = response.json()

            return CRMCredentials(
                access_token=data["access_token"],
                refresh_token=data.get("refresh_token"),
                instance_url=data["instance_url"],  # Critical: varies per customer
                expires_at=datetime.utcnow() + timedelta(hours=2),  # Salesforce ~2h
            )

    async def refresh_tokens(self, credentials: CRMCredentials) -> CRMCredentials:
        """
        Refresh OAuth tokens if expired.

        Args:
            credentials: Current credentials with refresh_token

        Returns:
            Updated credentials with new access_token
        """
        if not credentials.is_expired():
            return credentials

        if not credentials.refresh_token:
            raise CRMAuthError(self.name, "No refresh token available")

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                self.TOKEN_URL,
                data={
                    "grant_type": "refresh_token",
                    "client_id": settings.SALESFORCE_CLIENT_ID,
                    "client_secret": settings.SALESFORCE_CLIENT_SECRET,
                    "refresh_token": credentials.refresh_token,
                },
            )

            if response.status_code != 200:
                logger.error(f"Salesforce token refresh failed: {response.text}")
                raise CRMAuthError(
                    self.name,
                    "Token refresh failed",
                    status_code=response.status_code,
                )

            data = response.json()

            return CRMCredentials(
                access_token=data["access_token"],
                refresh_token=credentials.refresh_token,
                instance_url=data.get("instance_url", credentials.instance_url),
                expires_at=datetime.utcnow() + timedelta(hours=2),
            )

    async def validate_credentials(self, credentials: CRMCredentials) -> bool:
        """
        Validate credentials by making a test SOQL query.

        Args:
            credentials: Credentials to validate

        Returns:
            True if credentials are valid
        """
        if not credentials.instance_url:
            return False

        try:
            url = f"{credentials.instance_url}/services/data/{self.API_VERSION}/query"
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    url,
                    params={"q": "SELECT Id FROM Lead LIMIT 1"},
                    headers={"Authorization": f"Bearer {credentials.access_token}"},
                )
                return response.status_code == 200
        except Exception as e:
            logger.error(f"Salesforce credential validation failed: {e}")
            return False

    async def fetch_contacts(
        self,
        credentials: CRMCredentials,
        limit: Optional[int] = None,
        after_cursor: Optional[str] = None,
    ) -> AsyncGenerator[SyncProgressEvent, None]:
        """
        Fetch Leads from Salesforce via SOQL with pagination.

        Yields progress events as leads are fetched.

        Args:
            credentials: Valid Salesforce OAuth credentials
            limit: Maximum number of leads to fetch (None for all)
            after_cursor: Not used (Salesforce uses nextRecordsUrl)

        Yields:
            SyncProgressEvent objects for streaming progress
        """
        # Ensure fresh tokens
        credentials = await self.ensure_fresh_credentials(credentials)

        if not credentials.instance_url:
            yield SyncProgressEvent(
                event_type="error",
                message="No instance URL in credentials",
            )
            return

        yield SyncProgressEvent(
            event_type="start",
            message="Starting Salesforce sync",
        )

        fetched = 0
        base_url = f"{credentials.instance_url}/services/data/{self.API_VERSION}"

        # Build SOQL query
        fields = ", ".join(self.LEAD_FIELDS)
        query = f"SELECT {fields} FROM Lead ORDER BY CreatedDate DESC"
        if limit:
            query += f" LIMIT {limit}"

        next_url = f"{base_url}/query?q={query}"

        async with httpx.AsyncClient(timeout=60.0) as client:
            page = 0
            while next_url:
                response = await client.get(
                    next_url,
                    headers={"Authorization": f"Bearer {credentials.access_token}"},
                )

                # Handle errors
                if response.status_code == 401:
                    yield SyncProgressEvent(
                        event_type="error",
                        message="Authentication expired. Please reconnect.",
                    )
                    return

                if response.status_code != 200:
                    yield SyncProgressEvent(
                        event_type="error",
                        message=f"SOQL error: {response.status_code}",
                    )
                    return

                data = response.json()
                records = data.get("records", [])
                total_size = data.get("totalSize", 0)

                # Process records
                for record in records:
                    contact = CRMContact(
                        source_id=record["Id"],
                        first_name=record.get("FirstName"),
                        last_name=record.get("LastName"),
                        email=record.get("Email"),
                        phone=record.get("Phone"),
                        company_name=record.get("Company"),
                        job_title=record.get("Title"),
                        raw_data=record,
                    )
                    fetched += 1

                    yield SyncProgressEvent(
                        event_type="contact",
                        contacts_fetched=fetched,
                        contacts_total=total_size,
                        current_page=page,
                        message=f"Fetched: {contact.full_name}",
                        contact=contact,
                    )

                # Pagination
                next_records_url = data.get("nextRecordsUrl")
                if next_records_url:
                    next_url = f"{credentials.instance_url}{next_records_url}"
                    page += 1

                    yield SyncProgressEvent(
                        event_type="progress",
                        contacts_fetched=fetched,
                        contacts_total=total_size,
                        current_page=page,
                        message="Fetching more records...",
                    )
                else:
                    next_url = None

        yield SyncProgressEvent(
            event_type="complete",
            contacts_fetched=fetched,
            message=f"Sync complete: {fetched} leads",
        )

    def map_to_lead(
        self,
        contact: CRMContact,
        field_mapping: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """
        Map Salesforce Lead to SalesNest Lead model fields.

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
            "website": contact.raw_data.get("Website"),
            "source": "salesforce",
            "source_id": contact.source_id,
        }
