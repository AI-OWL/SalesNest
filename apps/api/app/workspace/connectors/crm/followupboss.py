"""Follow Up Boss workspace connector — API key auth, people as ingest events."""

from __future__ import annotations

import base64
from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional

import httpx

from app.features.crm.providers.followupboss import FollowUpBossProvider
from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

FUB_BASE_URL = "https://api.followupboss.com/v1"


class FollowUpBossConnector(BaseWorkspaceConnector):
    def __init__(self):
        self._crm = FollowUpBossProvider()

    @property
    def provider_id(self) -> str:
        return "followupboss"

    @property
    def display_name(self) -> str:
        return "Follow Up Boss"

    @property
    def auth_type(self) -> str:
        return "api_key"

    def is_configured(self) -> bool:
        return True

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        raise ConnectorError(self.provider_id, "Follow Up Boss uses API key authentication")

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        raise ConnectorError(self.provider_id, "Follow Up Boss uses API key authentication")

    async def connect_api_key(self, api_key: str) -> ConnectorCredentials:
        creds = ConnectorCredentials(access_token=api_key, extra={"api_key": api_key})
        if not await self.validate_credentials(creds):
            raise ConnectorAuthError(self.provider_id, "Invalid API key")
        return creds

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return credentials

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        from app.workspace.connectors.crm._credentials import connector_to_crm

        return await self._crm.validate_credentials(connector_to_crm(credentials))

    def _api_key(self, credentials: ConnectorCredentials) -> str:
        key = (credentials.extra or {}).get("api_key") or credentials.access_token
        if not key:
            raise ConnectorAuthError(self.provider_id, "No API key provided")
        return str(key)

    def _headers(self, credentials: ConnectorCredentials) -> Dict[str, str]:
        key = self._api_key(credentials)
        auth_bytes = base64.b64encode(f"{key}:".encode()).decode()
        return {
            "Authorization": f"Basic {auth_bytes}",
            "X-System": "SalesNest",
            "X-System-Key": "salesnest-integration",
            "Content-Type": "application/json",
        }

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                f"{FUB_BASE_URL}/people",
                params={"limit": min(limit, 50)},
                headers=self._headers(credentials),
            )
        if resp.status_code >= 400:
            raise ConnectorError(self.provider_id, resp.text, resp.status_code)
        return list(resp.json().get("people") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        offset = int(cursor.get("offset") or 0)
        page_size = min(page_size, 100)
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                f"{FUB_BASE_URL}/people",
                params={"limit": page_size, "offset": offset, "sort": "-created"},
                headers=self._headers(credentials),
            )
        if resp.status_code == 401:
            raise ConnectorAuthError(self.provider_id, "Invalid API key", 401)
        if resp.status_code >= 400:
            raise ConnectorError(self.provider_id, resp.text, resp.status_code)
        people = resp.json().get("people") or []
        for person in people:
            emails = person.get("emails") or []
            phones = person.get("phones") or []
            email = emails[0].get("value") if emails else None
            phone = phones[0].get("value") if phones else None
            name = " ".join(
                p for p in [person.get("firstName"), person.get("lastName")] if p
            )
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"person:{person.get('id')}",
                event_type="crm.person",
                occurred_at=datetime.now(timezone.utc),
                actor_email=email,
                snippet=(name or email or "")[:500],
                payload={
                    "record_type": "person",
                    "phone": phone,
                    "next_offset": offset + len(people),
                },
            )
