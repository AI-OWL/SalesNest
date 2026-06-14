"""Shared Google workspace app connector (OAuth 2.1 + API helpers)."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorError
from app.workspace.connectors.google.oauth import (
    build_google_oauth_url,
    exchange_google_code,
    google_get_json,
    refresh_google_tokens,
)
from app.workspace.contracts import ConnectorCredentials, IngestEventV1


class GoogleAppConnector(BaseWorkspaceConnector):
    def __init__(
        self,
        client_id: str,
        client_secret: str,
        *,
        provider_id: str,
        display_name: str,
        scopes: List[str],
        validate_url: str,
        validate_params: Optional[Dict[str, Any]] = None,
    ):
        self._client_id = client_id
        self._client_secret = client_secret
        self._provider_id = provider_id
        self._display_name = display_name
        self._scopes = scopes
        self._validate_url = validate_url
        self._validate_params = validate_params or {}

    @property
    def provider_id(self) -> str:
        return self._provider_id

    @property
    def display_name(self) -> str:
        return self._display_name

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "Google OAuth not configured")
        return build_google_oauth_url(
            client_id=self._client_id,
            redirect_uri=redirect_uri,
            state=state,
            scopes=self._scopes,
            code_challenge=code_challenge,
        )

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        return await exchange_google_code(
            client_id=self._client_id,
            client_secret=self._client_secret,
            code=code,
            redirect_uri=redirect_uri,
            provider=self.provider_id,
            scopes=self._scopes,
            code_verifier=code_verifier,
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return await refresh_google_tokens(
            client_id=self._client_id,
            client_secret=self._client_secret,
            credentials=credentials,
            provider=self.provider_id,
        )

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        try:
            await google_get_json(
                credentials,
                self._validate_url,
                params=self._validate_params,
                provider=self.provider_id,
            )
            return True
        except Exception:
            return False

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        return []
