"""
Abstract workspace connector — every provider (Slack, Gmail, Drive) implements this contract.
"""

from abc import ABC, abstractmethod
from typing import Any, AsyncIterator, Dict, List, Optional

from app.workspace.contracts import ConnectorCredentials, IngestEventV1


class ConnectorError(Exception):
    def __init__(self, provider: str, message: str, status_code: Optional[int] = None):
        self.provider = provider
        self.message = message
        self.status_code = status_code
        super().__init__(f"[{provider}] {message}")


class ConnectorAuthError(ConnectorError):
    pass


class BaseWorkspaceConnector(ABC):
    @property
    @abstractmethod
    def provider_id(self) -> str:
        pass

    @property
    @abstractmethod
    def display_name(self) -> str:
        pass

    @abstractmethod
    def get_oauth_url(self, state: str, redirect_uri: str, **kwargs) -> str:
        pass

    @abstractmethod
    async def exchange_code(
        self, code: str, redirect_uri: str, *, code_verifier: Optional[str] = None
    ) -> ConnectorCredentials:
        pass

    @abstractmethod
    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        pass

    @abstractmethod
    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        pass

    @abstractmethod
    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        pass

    @abstractmethod
    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        pass

    async def parse_webhook(
        self, payload: Dict[str, Any], headers: Dict[str, str]
    ) -> List[IngestEventV1]:
        return []

    async def search(
        self,
        credentials: ConnectorCredentials,
        query: str,
        *,
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        return []

    async def ensure_fresh_credentials(
        self, credentials: ConnectorCredentials, *, buffer_seconds: int = 300
    ) -> ConnectorCredentials:
        if credentials.is_expired(buffer_seconds) and credentials.refresh_token:
            return await self.refresh_credentials(credentials)
        return credentials
