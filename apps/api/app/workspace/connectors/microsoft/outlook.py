"""Microsoft Outlook workspace connector — pull mail via Graph API."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional

from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorError
from app.workspace.connectors.microsoft.oauth import (
    build_microsoft_oauth_url,
    exchange_microsoft_code,
    microsoft_get_json,
    refresh_microsoft_tokens,
)
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

OUTLOOK_SCOPES = ["Mail.Read", "User.Read", "offline_access"]


class OutlookConnector(BaseWorkspaceConnector):
    def __init__(
        self,
        client_id: str,
        client_secret: str,
        *,
        tenant_id: str = "common",
    ):
        self._client_id = client_id
        self._client_secret = client_secret
        self._tenant_id = tenant_id

    @property
    def provider_id(self) -> str:
        return "outlook"

    @property
    def display_name(self) -> str:
        return "Outlook"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "Microsoft OAuth not configured")
        return build_microsoft_oauth_url(
            client_id=self._client_id,
            tenant_id=self._tenant_id,
            redirect_uri=redirect_uri,
            state=state,
            scopes=OUTLOOK_SCOPES,
            code_challenge=code_challenge,
        )

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        return await exchange_microsoft_code(
            client_id=self._client_id,
            client_secret=self._client_secret,
            tenant_id=self._tenant_id,
            code=code,
            redirect_uri=redirect_uri,
            provider=self.provider_id,
            scopes=OUTLOOK_SCOPES,
            code_verifier=code_verifier,
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return await refresh_microsoft_tokens(
            client_id=self._client_id,
            client_secret=self._client_secret,
            tenant_id=self._tenant_id,
            credentials=credentials,
            provider=self.provider_id,
        )

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        try:
            await microsoft_get_json(credentials, "/me/messages", params={"$top": 1})
            return True
        except Exception:
            return False

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await microsoft_get_json(
            credentials, "/me/messages", params={"$top": min(limit, 50)}
        )
        return list(data.get("value") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        params: Dict[str, Any] = {"$top": min(page_size, 100), "$orderby": "receivedDateTime desc"}
        skip = cursor.get("skip")
        if skip:
            params["$skip"] = skip

        data = await microsoft_get_json(credentials, "/me/messages", params=params)
        for msg in data.get("value") or []:
            received = msg.get("receivedDateTime")
            occurred = None
            if received:
                try:
                    occurred = datetime.fromisoformat(received.replace("Z", "+00:00"))
                except ValueError:
                    occurred = datetime.now(timezone.utc)
            from_addr = (msg.get("from") or {}).get("emailAddress", {}).get("address")
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=str(msg.get("id", "")),
                event_type="outlook.message",
                occurred_at=occurred,
                actor_email=from_addr,
                snippet=(msg.get("bodyPreview") or msg.get("subject") or "")[:500],
                payload={
                    "subject": msg.get("subject"),
                    "web_link": msg.get("webLink"),
                    "conversation_id": msg.get("conversationId"),
                    "next_skip": (int(skip or 0) + len(data.get("value") or [])),
                },
            )
