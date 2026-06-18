"""Google Meet capture — Calendar OAuth + future Recall.ai bot."""

from __future__ import annotations

from typing import List, Optional

from app.call_capture.connectors.base import BaseCallCaptureConnector, CallCaptureConnectorError
from app.call_capture.contracts import AuthMethod
from app.workspace.connectors.google.oauth import (
    build_google_oauth_url,
    exchange_google_code,
    refresh_google_tokens,
)
from app.workspace.contracts import ConnectorCredentials

# Calendar read + Meet link detection from event hangoutLink / conferenceData
GOOGLE_MEET_SCOPES = [
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.events.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
]


class GoogleMeetCaptureConnector(BaseCallCaptureConnector):
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret

    @property
    def provider_id(self):
        return "google_meet"

    @property
    def display_name(self) -> str:
        return "Google Meet"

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
            raise CallCaptureConnectorError(self.provider_id, "Google OAuth not configured")
        return build_google_oauth_url(
            client_id=self._client_id,
            redirect_uri=redirect_uri,
            state=state,
            scopes=GOOGLE_MEET_SCOPES,
            code_challenge=code_challenge,
        )

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        creds = await exchange_google_code(
            client_id=self._client_id,
            client_secret=self._client_secret,
            code=code,
            redirect_uri=redirect_uri,
            provider=self.provider_id,
            scopes=GOOGLE_MEET_SCOPES,
            code_verifier=code_verifier,
        )
        return creds.model_copy(
            update={"extra": {**(creds.extra or {}), "capture_provider": "google_meet"}}
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return await refresh_google_tokens(
            client_id=self._client_id,
            client_secret=self._client_secret,
            credentials=credentials,
            provider=self.provider_id,
        )
