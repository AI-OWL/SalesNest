"""Twilio voice — mobile & landline call capture via virtual SaaS number."""

from __future__ import annotations

from app.call_capture.connectors.base import BaseCallCaptureConnector, CallCaptureConnectorError
from app.call_capture.contracts import AuthMethod


class TwilioVoiceCaptureConnector(BaseCallCaptureConnector):
    def __init__(self, account_sid: str, auth_token: str):
        self._account_sid = account_sid
        self._auth_token = auth_token

    @property
    def provider_id(self):
        return "twilio_voice"

    @property
    def display_name(self) -> str:
        return "Mobile & landline"

    @property
    def auth_method(self) -> AuthMethod:
        return "provision"

    def is_configured(self) -> bool:
        return bool(self._account_sid and self._auth_token)

    async def provision_connection(self, *, profile_email: str, config: dict) -> dict:
        if not self.is_configured():
            raise CallCaptureConnectorError(
                self.provider_id,
                "Twilio not configured — set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN",
            )
        return {
            "provision_status": "pending_number",
            "profile_email": profile_email,
            "forwarding_instructions": (
                "SalesNest will assign a virtual number. Forward your mobile to it "
                "or provision a dedicated line for recorded calls."
            ),
            **config,
        }
