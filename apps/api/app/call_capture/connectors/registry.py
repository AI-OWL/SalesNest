"""Call capture connector registry."""

from __future__ import annotations

from typing import Dict, Optional

from app.call_capture.connectors.base import BaseCallCaptureConnector
from app.call_capture.connectors.env import CallCaptureConnectorEnv
from app.call_capture.connectors.google_meet.connector import GoogleMeetCaptureConnector
from app.call_capture.connectors.twilio_voice.connector import TwilioVoiceCaptureConnector
from app.call_capture.connectors.webex.connector import WebexCaptureConnector
from app.call_capture.connectors.whatsapp.connector import WhatsAppCaptureConnector
from app.call_capture.connectors.zoom.connector import ZoomCaptureConnector


def build_connector_registry(
    env: Optional[CallCaptureConnectorEnv] = None,
) -> Dict[str, BaseCallCaptureConnector]:
    e = env or CallCaptureConnectorEnv.from_settings()
    return {
        "google_meet": GoogleMeetCaptureConnector(e.google_client_id, e.google_client_secret),
        "zoom": ZoomCaptureConnector(e.zoom_client_id, e.zoom_client_secret),
        "webex": WebexCaptureConnector(e.webex_client_id, e.webex_client_secret),
        "twilio_voice": TwilioVoiceCaptureConnector(e.twilio_account_sid, e.twilio_auth_token),
        "whatsapp": WhatsAppCaptureConnector(e.twilio_account_sid, e.twilio_auth_token),
    }


def get_call_capture_connector(
    provider: str,
    env: Optional[CallCaptureConnectorEnv] = None,
) -> Optional[BaseCallCaptureConnector]:
    return build_connector_registry(env).get(provider)
