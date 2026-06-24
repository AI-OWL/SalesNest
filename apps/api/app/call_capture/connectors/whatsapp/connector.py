"""WhatsApp calls — Twilio WhatsApp Business API (Phase 2)."""

from __future__ import annotations

from app.call_capture.connectors.base import BaseCallCaptureConnector, CallCaptureConnectorError
from app.call_capture.contracts import AuthMethod


class WhatsAppCaptureConnector(BaseCallCaptureConnector):
    def __init__(self, account_sid: str, auth_token: str):
        self._account_sid = account_sid
        self._auth_token = auth_token

    @property
    def provider_id(self):
        return "whatsapp"

    @property
    def display_name(self) -> str:
        return "WhatsApp calls"

    @property
    def auth_method(self) -> AuthMethod:
        return "webhook"

    def is_configured(self) -> bool:
        return bool(self._account_sid and self._auth_token)

    async def provision_connection(self, *, profile_email: str, config: dict) -> dict:
        raise CallCaptureConnectorError(
            self.provider_id,
            "WhatsApp call capture is coming in Phase 2",
        )
