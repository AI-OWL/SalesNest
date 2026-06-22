"""Call capture connector base contract."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Optional

from app.call_capture.contracts import AuthMethod, CallCaptureProviderId
from app.workspace.contracts import ConnectorCredentials


class CallCaptureConnectorError(Exception):
    def __init__(self, provider: str, message: str, status_code: Optional[int] = None):
        self.provider = provider
        self.message = message
        self.status_code = status_code
        super().__init__(f"[{provider}] {message}")


class CallCaptureAuthError(CallCaptureConnectorError):
    pass


class BaseCallCaptureConnector(ABC):
    """OAuth / provision connector for a single communication medium."""

    @property
    @abstractmethod
    def provider_id(self) -> CallCaptureProviderId:
        pass

    @property
    @abstractmethod
    def display_name(self) -> str:
        pass

    @property
    @abstractmethod
    def auth_method(self) -> AuthMethod:
        pass

    @abstractmethod
    def is_configured(self) -> bool:
        pass

    def get_oauth_url(
        self,
        state: str,
        redirect_uri: str,
        *,
        code_challenge: Optional[str] = None,
    ) -> str:
        raise CallCaptureConnectorError(self.provider_id, "OAuth not supported for this provider")

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        raise CallCaptureConnectorError(self.provider_id, "OAuth not supported for this provider")

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return credentials

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        return bool(credentials.access_token)

    async def provision_connection(self, *, profile_email: str, config: dict) -> dict:
        """Non-OAuth connect (e.g. Twilio virtual number). Returns config patch."""
        raise CallCaptureConnectorError(
            self.provider_id, "Provision not supported for this provider"
        )
