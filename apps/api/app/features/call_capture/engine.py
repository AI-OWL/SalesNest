"""Call capture orchestration — providers, OAuth, provision."""

from __future__ import annotations

import logging
from typing import List, Optional
from uuid import UUID

from app.call_capture.connectors.base import CallCaptureConnectorError
from app.call_capture.connectors.env import CallCaptureConnectorEnv
from app.call_capture.connectors.registry import get_call_capture_connector
from app.call_capture.contracts import CallCaptureProviderMeta
from app.workspace.connectors.google.oauth import generate_pkce_pair

from .data import CallCaptureData
from .dto import CallCaptureConnectionResponse, CallCaptureProvidersResponse, OAuthURLResponse
from .oauth_state_store import CallCaptureOAuthStateStore

logger = logging.getLogger(__name__)

CALL_CAPTURE_PROVIDERS: List[CallCaptureProviderMeta] = [
    CallCaptureProviderMeta(
        id="google_meet",
        name="Google Meet",
        description="Connect Google Calendar — SalesNest agent joins Meet calls, records, and analyzes.",
        auth_method="oauth2",
        tech_stack="Calendar API webhooks + Recall.ai",
        phase="beta",
        logo_key="google_meet",
    ),
    CallCaptureProviderMeta(
        id="zoom",
        name="Zoom",
        description="Authorize Zoom — bot joins scheduled meetings for live notes and post-call debrief.",
        auth_method="oauth2",
        tech_stack="Zoom OAuth + Recall.ai",
        phase="beta",
        logo_key="zoom",
    ),
    CallCaptureProviderMeta(
        id="webex",
        name="Webex",
        description="Connect Cisco Webex meetings for automated capture and coaching analysis.",
        auth_method="oauth2",
        tech_stack="Webex OAuth + Recall.ai",
        phase="beta",
        logo_key="webex",
    ),
    CallCaptureProviderMeta(
        id="twilio_voice",
        name="Mobile & landline",
        description="Provision a virtual SalesNest number — forward mobile or landline for recorded calls.",
        auth_method="provision",
        tech_stack="Twilio / Telnyx CPaaS",
        phase="beta",
        bot_provider=None,
        logo_key="phone",
    ),
    CallCaptureProviderMeta(
        id="whatsapp",
        name="WhatsApp calls",
        description="Capture WhatsApp voice calls via Business API or on-device plugin.",
        auth_method="webhook",
        tech_stack="Twilio WhatsApp Business API",
        phase="coming_soon",
        bot_provider=None,
        logo_key="whatsapp",
    ),
]


class CallCaptureEngine:
    def __init__(self):
        self.data = CallCaptureData()
        self.oauth_states = CallCaptureOAuthStateStore()
        self._env = CallCaptureConnectorEnv.from_settings()

    def list_providers(self) -> CallCaptureProvidersResponse:
        out: List[CallCaptureProviderMeta] = []
        for meta in CALL_CAPTURE_PROVIDERS:
            connector = get_call_capture_connector(meta.id, self._env)
            if meta.phase != "coming_soon" and connector and not connector.is_configured():
                patched = meta.model_copy(update={"phase": "coming_soon"})
                out.append(patched)
            else:
                out.append(meta)
        return CallCaptureProvidersResponse(providers=out)

    async def list_connections(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
    ) -> List[CallCaptureConnectionResponse]:
        return self.data.list_connections(
            organization_id=organization_id,
            profile_id=profile_id,
        )

    async def get_oauth_url(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        redirect_uri: str,
    ) -> OAuthURLResponse:
        connector = get_call_capture_connector(provider, self._env)
        if not connector:
            raise ValueError(f"Unknown provider: {provider}")
        if not connector.is_configured():
            raise ValueError(f"{connector.display_name} OAuth is not configured on the server")
        code_verifier, code_challenge = generate_pkce_pair()
        state = self.oauth_states.create(
            organization_id=organization_id,
            profile_id=profile_id,
            provider=provider,
            code_verifier=code_verifier,
            redirect_uri=redirect_uri,
        )
        url = connector.get_oauth_url(state, redirect_uri, code_challenge=code_challenge)
        return OAuthURLResponse(url=url, state=state)

    async def handle_oauth_callback(
        self,
        *,
        provider: str,
        code: str,
        state: str,
    ) -> CallCaptureConnectionResponse:
        record = self.oauth_states.consume(state, provider)
        if not record:
            raise ValueError("Invalid or expired OAuth state")

        connector = get_call_capture_connector(provider, self._env)
        if not connector:
            raise ValueError(f"Unknown provider: {provider}")

        credentials = await connector.exchange_code(
            code,
            record.redirect_uri,
            code_verifier=record.code_verifier,
        )
        if not await connector.validate_credentials(credentials):
            raise CallCaptureConnectorError(provider, "Connected but credentials validation failed")

        return self.data.upsert_oauth_connection(
            organization_id=record.organization_id,
            profile_id=record.profile_id,
            provider=provider,
            credentials=credentials,
            connection_kind=connector.auth_method,
        )

    async def update_connection_settings(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        auto_join_google_meet: Optional[bool] = None,
    ) -> CallCaptureConnectionResponse:
        if provider != "google_meet":
            raise ValueError("Only Google Meet supports auto-join settings")

        patch: dict = {}
        if auto_join_google_meet is not None:
            patch["auto_join_google_meet"] = bool(auto_join_google_meet)

        updated = self.data.update_connection_config(
            organization_id=organization_id,
            profile_id=profile_id,
            provider=provider,
            config_patch=patch,
            allowed_statuses=("connected", "pending"),
        )
        if not updated:
            raise ValueError("Connect Google Meet before changing auto-join settings")
        return updated

    async def provision_connection(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        profile_email: str,
        config: dict,
    ) -> CallCaptureConnectionResponse:
        connector = get_call_capture_connector(provider, self._env)
        if not connector:
            raise ValueError(f"Unknown provider: {provider}")
        patch = await connector.provision_connection(profile_email=profile_email, config=config)
        return self.data.upsert_provision_connection(
            organization_id=organization_id,
            profile_id=profile_id,
            provider=provider,
            config=patch,
        )

    async def activate_twilio_number(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        twilio_phone_number: str,
    ) -> CallCaptureConnectionResponse:
        return self.data.activate_twilio_connection(
            organization_id=organization_id,
            profile_id=profile_id,
            twilio_phone_number=twilio_phone_number,
        )

    async def disconnect(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
    ) -> bool:
        return self.data.disconnect(
            organization_id=organization_id,
            profile_id=profile_id,
            provider=provider,
        )
