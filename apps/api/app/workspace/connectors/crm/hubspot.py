"""HubSpot workspace connector — contacts + deals into structured ingest events."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional
from urllib.parse import urlencode

import httpx

from app.features.crm.providers.hubspot import HubSpotProvider
from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

HUBSPOT_AUTH_URL = "https://app.hubspot.com/oauth/authorize"
HUBSPOT_TOKEN_URL = "https://api.hubapi.com/oauth/v1/token"
HUBSPOT_CONTACTS_URL = "https://api.hubapi.com/crm/v3/objects/contacts"
HUBSPOT_DEALS_URL = "https://api.hubapi.com/crm/v3/objects/deals"
HUBSPOT_SCOPES = ["crm.objects.contacts.read", "crm.objects.deals.read"]


class HubSpotConnector(BaseWorkspaceConnector):
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret
        self._crm = HubSpotProvider()

    @property
    def provider_id(self) -> str:
        return "hubspot"

    @property
    def display_name(self) -> str:
        return "HubSpot"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "HubSpot OAuth not configured")
        params = {
            "client_id": self._client_id,
            "redirect_uri": redirect_uri,
            "scope": " ".join(HUBSPOT_SCOPES),
            "state": state,
        }
        return f"{HUBSPOT_AUTH_URL}?{urlencode(params)}"

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                HUBSPOT_TOKEN_URL,
                data={
                    "grant_type": "authorization_code",
                    "client_id": self._client_id,
                    "client_secret": self._client_secret,
                    "redirect_uri": redirect_uri,
                    "code": code,
                },
            )
        if resp.status_code != 200:
            raise ConnectorAuthError(
                self.provider_id, f"Token exchange failed: {resp.text}", resp.status_code
            )
        data = resp.json()
        from datetime import timedelta

        expires_at = datetime.utcnow() + timedelta(seconds=int(data.get("expires_in", 3600)))
        return ConnectorCredentials(
            access_token=data.get("access_token"),
            refresh_token=data.get("refresh_token"),
            expires_at=expires_at,
            scopes=HUBSPOT_SCOPES,
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        if not credentials.refresh_token:
            raise ConnectorAuthError(self.provider_id, "No refresh token available")
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                HUBSPOT_TOKEN_URL,
                data={
                    "grant_type": "refresh_token",
                    "client_id": self._client_id,
                    "client_secret": self._client_secret,
                    "refresh_token": credentials.refresh_token,
                },
            )
        if resp.status_code != 200:
            raise ConnectorAuthError(
                self.provider_id, f"Refresh failed: {resp.text}", resp.status_code
            )
        data = resp.json()
        from datetime import timedelta

        expires_at = datetime.utcnow() + timedelta(seconds=int(data.get("expires_in", 3600)))
        return ConnectorCredentials(
            access_token=data.get("access_token"),
            refresh_token=data.get("refresh_token") or credentials.refresh_token,
            expires_at=expires_at,
            scopes=credentials.scopes or HUBSPOT_SCOPES,
            extra=credentials.extra,
        )

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        from app.workspace.connectors.crm._credentials import connector_to_crm

        return await self._crm.validate_credentials(connector_to_crm(credentials))

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await self._hubspot_get(credentials, HUBSPOT_CONTACTS_URL, {"limit": min(limit, 50)})
        return list(data.get("results") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        params: Dict[str, Any] = {
            "limit": min(page_size, 100),
            "properties": "firstname,lastname,email,company,jobtitle,lifecyclestage",
        }
        after = cursor.get("contacts_after")
        if after:
            params["after"] = after
        contacts = await self._hubspot_get(credentials, HUBSPOT_CONTACTS_URL, params)
        for item in contacts.get("results") or []:
            props = item.get("properties") or {}
            name = " ".join(p for p in [props.get("firstname"), props.get("lastname")] if p)
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"contact:{item.get('id')}",
                event_type="crm.contact",
                occurred_at=datetime.now(timezone.utc),
                actor_email=props.get("email"),
                snippet=(name or props.get("email") or "")[:500],
                payload={
                    "record_type": "contact",
                    "company": props.get("company"),
                    "job_title": props.get("jobtitle"),
                    "lifecycle_stage": props.get("lifecyclestage"),
                    "next_cursor": (contacts.get("paging") or {}).get("next", {}).get("after"),
                },
            )

        deal_params: Dict[str, Any] = {
            "limit": min(page_size, 100),
            "properties": "dealname,dealstage,amount,closedate,hs_closed_lost_reason",
        }
        deal_after = cursor.get("deals_after")
        if deal_after:
            deal_params["after"] = deal_after
        deals = await self._hubspot_get(credentials, HUBSPOT_DEALS_URL, deal_params)
        for item in deals.get("results") or []:
            props = item.get("properties") or {}
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"deal:{item.get('id')}",
                event_type="crm.deal",
                occurred_at=datetime.now(timezone.utc),
                snippet=(props.get("dealname") or "")[:500],
                payload={
                    "record_type": "deal",
                    "stage": props.get("dealstage"),
                    "amount": props.get("amount"),
                    "close_date": props.get("closedate"),
                    "lost_reason": props.get("hs_closed_lost_reason"),
                    "next_cursor": (deals.get("paging") or {}).get("next", {}).get("after"),
                },
            )

    async def _hubspot_get(
        self, credentials: ConnectorCredentials, url: str, params: Dict[str, Any]
    ) -> dict:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                url,
                params=params,
                headers={"Authorization": f"Bearer {credentials.access_token}"},
            )
        if resp.status_code == 401:
            raise ConnectorAuthError(self.provider_id, "Unauthorized", 401)
        if resp.status_code >= 400:
            raise ConnectorError(self.provider_id, resp.text, resp.status_code)
        return resp.json()
