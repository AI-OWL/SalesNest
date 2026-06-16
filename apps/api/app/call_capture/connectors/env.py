"""OAuth client credentials for call capture connectors."""

from __future__ import annotations

from dataclasses import dataclass

from app.config import settings


@dataclass(frozen=True)
class CallCaptureConnectorEnv:
    google_client_id: str = ""
    google_client_secret: str = ""
    zoom_client_id: str = ""
    zoom_client_secret: str = ""
    webex_client_id: str = ""
    webex_client_secret: str = ""
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    recall_api_key: str = ""

    @classmethod
    def from_settings(cls) -> "CallCaptureConnectorEnv":
        return cls(
            google_client_id=settings.GOOGLE_CLIENT_ID,
            google_client_secret=settings.GOOGLE_CLIENT_SECRET,
            zoom_client_id=settings.ZOOM_CLIENT_ID,
            zoom_client_secret=settings.ZOOM_CLIENT_SECRET,
            webex_client_id=settings.WEBEX_CLIENT_ID,
            webex_client_secret=settings.WEBEX_CLIENT_SECRET,
            twilio_account_sid=settings.TWILIO_ACCOUNT_SID,
            twilio_auth_token=settings.TWILIO_AUTH_TOKEN,
            recall_api_key=settings.RECALL_API_KEY,
        )
