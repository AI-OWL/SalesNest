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
        # getattr keeps older deploys / partial Settings objects from crashing routes.
        g = getattr
        return cls(
            google_client_id=g(settings, "GOOGLE_CLIENT_ID", "") or "",
            google_client_secret=g(settings, "GOOGLE_CLIENT_SECRET", "") or "",
            zoom_client_id=g(settings, "ZOOM_CLIENT_ID", "") or "",
            zoom_client_secret=g(settings, "ZOOM_CLIENT_SECRET", "") or "",
            webex_client_id=g(settings, "WEBEX_CLIENT_ID", "") or "",
            webex_client_secret=g(settings, "WEBEX_CLIENT_SECRET", "") or "",
            twilio_account_sid=g(settings, "TWILIO_ACCOUNT_SID", "") or "",
            twilio_auth_token=g(settings, "TWILIO_AUTH_TOKEN", "") or "",
            recall_api_key=g(settings, "RECALL_API_KEY", "") or "",
        )
