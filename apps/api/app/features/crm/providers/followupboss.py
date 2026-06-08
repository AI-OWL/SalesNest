"""
Follow Up Boss CRM Provider

Simple API Key authentication with People API.
"""

import base64
import logging
from typing import Any, AsyncGenerator, Dict, Optional

import httpx

from app.features.intelligence.research.identity_card import PERSONAL_EMAIL_DOMAINS

from .base import (
    AuthType,
    CRMAuthError,
    CRMContact,
    CRMCredentials,
    CRMProvider,
    CRMProviderError,
    SyncProgressEvent,
)

logger = logging.getLogger(__name__)


class FollowUpBossProvider(CRMProvider):
    """
    Follow Up Boss CRM integration.

    Uses API Key authentication with Basic Auth.
    Primarily used in real estate industry.
    """

    BASE_URL = "https://api.followupboss.com/v1"

    # System identification headers (required by Follow Up Boss)
    SYSTEM_NAME = "SalesNest"
    SYSTEM_KEY = "salesnest-integration"

    @property
    def name(self) -> str:
        return "Follow Up Boss"

    @property
    def provider_id(self) -> str:
        return "followupboss"

    @property
    def auth_type(self) -> AuthType:
        return AuthType.API_KEY

    @property
    def description(self) -> str:
        return "Connect your Follow Up Boss account"

    def get_oauth_url(self, state: str, redirect_uri: str) -> Optional[str]:
        """
        Not applicable for API key auth.

        Returns:
            None
        """
        return None

    async def exchange_code(self, code: str, redirect_uri: str) -> CRMCredentials:
        """
        Not applicable for API key auth.

        Raises:
            CRMProviderError
        """
        raise CRMProviderError(self.name, "Follow Up Boss uses API key authentication, not OAuth")

    async def refresh_tokens(self, credentials: CRMCredentials) -> CRMCredentials:
        """
        API keys don't expire, so just return the same credentials.

        Args:
            credentials: Current credentials

        Returns:
            Same credentials (no refresh needed)
        """
        return credentials

    def _get_auth_headers(self, credentials: CRMCredentials) -> Dict[str, str]:
        """
        Build authentication headers for Follow Up Boss API.

        Uses Basic auth with API key as username and empty password.

        Args:
            credentials: Credentials containing api_key

        Returns:
            Headers dict with Authorization and system headers
        """
        if not credentials.api_key:
            raise CRMAuthError(self.name, "No API key provided")

        # Basic auth: api_key as username, empty password
        auth_string = f"{credentials.api_key}:"
        auth_bytes = base64.b64encode(auth_string.encode()).decode()

        return {
            "Authorization": f"Basic {auth_bytes}",
            "X-System": self.SYSTEM_NAME,
            "X-System-Key": self.SYSTEM_KEY,
            "Content-Type": "application/json",
        }

    async def validate_credentials(self, credentials: CRMCredentials) -> bool:
        """
        Validate API key by fetching one person.

        Args:
            credentials: Credentials with api_key

        Returns:
            True if API key is valid
        """
        try:
            headers = self._get_auth_headers(credentials)
            logger.info(f"Validating Follow Up Boss credentials...")

            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    f"{self.BASE_URL}/people",
                    params={"limit": 1},
                    headers=headers,
                )
                logger.info(f"Follow Up Boss validation response: {response.status_code}")
                if response.status_code != 200:
                    logger.error(f"Follow Up Boss validation failed: {response.text}")
                return response.status_code == 200
        except Exception as e:
            logger.error(f"Follow Up Boss credential validation failed: {e}")
            return False

    async def fetch_contacts(
        self,
        credentials: CRMCredentials,
        limit: Optional[int] = None,
        after_cursor: Optional[str] = None,
    ) -> AsyncGenerator[SyncProgressEvent, None]:
        """
        Fetch people from Follow Up Boss with pagination.

        Yields progress events as contacts are fetched.

        Args:
            credentials: Valid credentials with api_key
            limit: Maximum number of contacts to fetch (None for all)
            after_cursor: Offset for pagination

        Yields:
            SyncProgressEvent objects for streaming progress
        """
        headers = self._get_auth_headers(credentials)

        yield SyncProgressEvent(
            event_type="start",
            message="Starting Follow Up Boss sync",
        )

        fetched = 0
        offset = int(after_cursor) if after_cursor else 0
        page_size = 100

        async with httpx.AsyncClient(timeout=60.0) as client:
            while True:
                response = await client.get(
                    f"{self.BASE_URL}/people",
                    params={
                        "limit": page_size,
                        "offset": offset,
                        "sort": "-created",  # Newest first
                    },
                    headers=headers,
                )

                if response.status_code == 401:
                    yield SyncProgressEvent(
                        event_type="error",
                        message="Invalid API key. Please check your credentials.",
                    )
                    return

                if response.status_code != 200:
                    yield SyncProgressEvent(
                        event_type="error",
                        message=f"API error: {response.status_code}",
                    )
                    return

                data = response.json()
                people = data.get("people", [])

                if not people:
                    break

                # Process people
                for person in people:
                    # Extract primary email/phone from arrays
                    emails = person.get("emails", [])
                    phones = person.get("phones", [])
                    addresses = person.get("addresses", [])

                    primary_email = emails[0].get("value") if emails else None
                    primary_phone = phones[0].get("value") if phones else None

                    contact = CRMContact(
                        source_id=str(person["id"]),
                        first_name=person.get("firstName"),
                        last_name=person.get("lastName"),
                        email=primary_email,
                        phone=primary_phone,
                        raw_data=person,
                    )
                    fetched += 1

                    yield SyncProgressEvent(
                        event_type="contact",
                        contacts_fetched=fetched,
                        message=f"Fetched: {contact.full_name}",
                        contact=contact,
                    )

                    # Check limit
                    if limit and fetched >= limit:
                        break

                # Check if we should continue
                if len(people) < page_size or (limit and fetched >= limit):
                    break

                offset += page_size

                yield SyncProgressEvent(
                    event_type="progress",
                    contacts_fetched=fetched,
                    message=f"Fetching more contacts (offset {offset})...",
                )

        yield SyncProgressEvent(
            event_type="complete",
            contacts_fetched=fetched,
            message=f"Sync complete: {fetched} people",
        )

    def map_to_lead(
        self,
        contact: CRMContact,
        field_mapping: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """
        Map Follow Up Boss person to Lead model fields.

        Args:
            contact: Normalized CRM contact
            field_mapping: Optional custom field mappings

        Returns:
            Dictionary of Lead model fields
        """
        email_domain = None
        if contact.email and "@" in contact.email:
            domain = contact.email.rsplit("@", 1)[1].strip().lower()
            if domain and domain not in PERSONAL_EMAIL_DOMAINS:
                email_domain = domain

        return {
            "first_name": contact.first_name,
            "last_name": contact.last_name,
            "email": contact.email,
            "email_domain": email_domain,
            "phone": contact.phone,
            "source": "followupboss",
            "source_id": contact.source_id,
        }
