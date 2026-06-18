"""Webex capture — OAuth 2.0 + future Recall.ai bot."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional
from urllib.parse import urlencode

import httpx

from app.call_capture.connectors.base import (
    BaseCallCaptureConnector,
    CallCaptureAuthError,
    CallCaptureConnectorError,
)
from app.call_capture.contracts import AuthMethod
from app.workspace.contracts import ConnectorCredentials

WEBEX_AUTH_URL = "https://webexapis.com/v1/authorize"
WEBEX_TOKEN_URL = "https://webexapis.com/v1/access_token"
WEBEX_SCOPES = [
    "spark:all",
    "meeting:schedules_read",
    "meeting:recordings_read",
]


class WebexCaptureConnector(BaseCallCaptureConnector):
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret

    @property
    def provider_id(self):
        return "webex"

    @property
    def display_name(self) -> str:
        return "Webex"

    @property
    def auth_method(self) -> AuthMethod:
        return "oauth2"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self,
        state: str,
        redirect_uri: str,
        *,
        code_challenge: Optional[str] = None,
    ) -> str:
        if not self.is_configured():
            raise CallCaptureConnectorError(self.provider_id, "Webex OAuth not configured")
        params = {
            "client_id": self._client_id,
            "response_type": "code",
            "redirect_uri": redirect_uri,
            "scope": " ".join(WEBEX_SCOPES),
            "state": state,
        }
        return f"{WEBEX_AUTH_URL}?{urlencode(params)}"

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                WEBEX_TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "client_id": self._client_id,
                    "client_secret": self._client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                },
            )
        if resp.status_code != 200:
            raise CallCaptureAuthError(
                self.provider_id, f"Token exchange failed: {resp.text}", resp.status_code
            )
        data = resp.json()
        expires_at = None
        if data.get("expires_in"):
            expires_at = datetime.utcnow() + timedelta(seconds=int(data["expires_in"]))
        return ConnectorCredentials(
            access_token=data.get("access_token"),
            refresh_token=data.get("refresh_token"),
            expires_at=expires_at,
            token_type="Bearer",
            scopes=WEBEX_SCOPES,
            extra={"capture_provider": "webex"},
        )
