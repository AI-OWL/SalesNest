"""
CRM Provider Abstract Base Class

Defines the interface that all CRM providers must implement.
Follows the SearchProvider pattern from intelligence/search/providers.py.
"""

from abc import ABC, abstractmethod
from datetime import datetime
from enum import Enum
from typing import Any, AsyncGenerator, Dict, List, Optional

from pydantic import BaseModel, Field

# ============================================================================
# Enums
# ============================================================================


class AuthType(str, Enum):
    """Authentication type for CRM providers."""

    OAUTH2 = "oauth2"
    API_KEY = "api_key"


# ============================================================================
# Models
# ============================================================================


class CRMProviderInfo(BaseModel):
    """Provider metadata for display."""

    id: str
    name: str
    auth_type: AuthType
    description: str
    logo_url: Optional[str] = None


class CRMCredentials(BaseModel):
    """
    Credential container for CRM authentication.

    Structure varies by provider:
    - OAuth2 (HubSpot, Salesforce): access_token, refresh_token, expires_at
    - API Key (Follow Up Boss): api_key
    """

    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    expires_at: Optional[datetime] = None
    api_key: Optional[str] = None
    instance_url: Optional[str] = None  # For Salesforce
    extra: Dict[str, Any] = Field(default_factory=dict)

    def is_expired(self) -> bool:
        """Check if OAuth token is expired."""
        if self.expires_at is None:
            return False
        return datetime.utcnow() >= self.expires_at


class CRMContact(BaseModel):
    """
    Normalized contact from any CRM.

    All providers map their contact data to this structure.
    """

    source_id: str  # ID in the CRM system
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    company_name: Optional[str] = None
    job_title: Optional[str] = None
    linkedin_url: Optional[str] = None
    lifecycle_stage: Optional[str] = None
    raw_data: Dict[str, Any] = Field(default_factory=dict)  # Original CRM data

    @property
    def full_name(self) -> str:
        """Get full name from first and last name."""
        parts = [self.first_name, self.last_name]
        return " ".join(p for p in parts if p) or "Unknown"


class SyncProgressEvent(BaseModel):
    """Progress event for sync streaming via SSE."""

    event_type: str  # 'start', 'progress', 'contact', 'complete', 'error'
    message: Optional[str] = None
    contacts_fetched: int = 0
    contacts_total: Optional[int] = None
    contacts_created: int = 0
    contacts_updated: int = 0
    current_page: int = 0
    total_pages: Optional[int] = None
    contact: Optional[CRMContact] = None  # For 'contact' events


# ============================================================================
# Exceptions
# ============================================================================


class CRMProviderError(Exception):
    """Exception raised when a CRM provider encounters an error."""

    def __init__(
        self,
        provider: str,
        message: str,
        code: Optional[str] = None,
        status_code: Optional[int] = None,
    ):
        self.provider = provider
        self.message = message
        self.code = code
        self.status_code = status_code
        super().__init__(f"{provider}: {message}")


class CRMAuthError(CRMProviderError):
    """Authentication or authorization error."""

    pass


class CRMRateLimitError(CRMProviderError):
    """Rate limit exceeded error."""

    pass


# ============================================================================
# Abstract Base Class
# ============================================================================


class CRMProvider(ABC):
    """
    Abstract base class for CRM providers.

    All CRM integrations must implement this interface.
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable provider name (e.g., 'HubSpot')."""
        pass

    @property
    @abstractmethod
    def provider_id(self) -> str:
        """Unique provider identifier (e.g., 'hubspot')."""
        pass

    @property
    @abstractmethod
    def auth_type(self) -> AuthType:
        """Authentication type: AuthType.OAUTH2 or AuthType.API_KEY."""
        pass

    @property
    def description(self) -> str:
        """Provider description for display."""
        return f"Sync contacts from {self.name}"

    @property
    def logo_url(self) -> Optional[str]:
        """URL to provider logo."""
        return f"/logos/{self.provider_id}.svg"

    # =========================================================================
    # OAuth Methods (for OAuth2 providers)
    # =========================================================================

    @abstractmethod
    def get_oauth_url(self, state: str, redirect_uri: str) -> Optional[str]:
        """
        Get OAuth authorization URL for redirect.

        Args:
            state: CSRF protection state parameter
            redirect_uri: Callback URL after authorization

        Returns:
            Authorization URL or None for API key providers
        """
        pass

    @abstractmethod
    async def exchange_code(self, code: str, redirect_uri: str) -> CRMCredentials:
        """
        Exchange OAuth authorization code for tokens.

        Args:
            code: Authorization code from OAuth callback
            redirect_uri: Same redirect_uri used in authorization

        Returns:
            CRMCredentials with tokens

        Raises:
            CRMProviderError for API key providers or on failure
        """
        pass

    @abstractmethod
    async def refresh_tokens(self, credentials: CRMCredentials) -> CRMCredentials:
        """
        Refresh OAuth tokens if expired.

        Args:
            credentials: Current credentials with refresh_token

        Returns:
            Updated credentials with new access_token

        Note:
            No-op for API key providers (returns same credentials)
        """
        pass

    # =========================================================================
    # Common Methods
    # =========================================================================

    @abstractmethod
    async def validate_credentials(self, credentials: CRMCredentials) -> bool:
        """
        Validate that credentials are working.

        Args:
            credentials: Credentials to validate

        Returns:
            True if credentials are valid and working
        """
        pass

    @abstractmethod
    async def fetch_contacts(
        self,
        credentials: CRMCredentials,
        limit: Optional[int] = None,
        after_cursor: Optional[str] = None,
    ) -> AsyncGenerator[SyncProgressEvent, None]:
        """
        Fetch contacts from CRM with pagination.

        Yields progress events as contacts are fetched.

        Args:
            credentials: Valid credentials for API access
            limit: Maximum number of contacts to fetch (None for all)
            after_cursor: Pagination cursor for incremental sync

        Yields:
            SyncProgressEvent objects for streaming progress
        """
        pass

    @abstractmethod
    def map_to_lead(
        self,
        contact: CRMContact,
        field_mapping: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """
        Map CRM contact to Lead model fields.

        Args:
            contact: Normalized CRM contact
            field_mapping: Optional custom field mappings

        Returns:
            Dictionary of Lead model fields
        """
        pass

    # =========================================================================
    # Utility Methods
    # =========================================================================

    def is_configured(self) -> bool:
        """
        Check if the provider is properly configured.

        Override in subclasses to check for required settings.
        """
        return True

    async def ensure_fresh_credentials(
        self,
        credentials: CRMCredentials,
    ) -> CRMCredentials:
        """
        Ensure credentials are fresh (refresh if expired).

        Convenience method that handles token refresh automatically.
        """
        if self.auth_type == AuthType.OAUTH2 and credentials.is_expired():
            return await self.refresh_tokens(credentials)
        return credentials
