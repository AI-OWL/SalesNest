"""Salesforce workspace connector — leads + opportunities as ingest events."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, AsyncIterator, Dict, List, Optional
from urllib.parse import urlencode

import httpx

from app.features.crm.providers.salesforce import SalesforceProvider
from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorAuthError, ConnectorError
from app.workspace.connectors.google.oauth import generate_pkce_pair
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

SF_AUTH_URL = "https://login.salesforce.com/services/oauth2/authorize"
SF_TOKEN_URL = "https://login.salesforce.com/services/oauth2/token"
SF_API_VERSION = "v59.0"
SF_SCOPES = ["api", "refresh_token"]


class SalesforceConnector(BaseWorkspaceConnector):
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret
        self._crm = SalesforceProvider()

    @property
    def provider_id(self) -> str:
        return "salesforce"

    @property
    def display_name(self) -> str:
        return "Salesforce"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "Salesforce OAuth not configured")
        if not code_challenge:
            _, code_challenge = generate_pkce_pair()
        params = {
            "response_type": "code",
            "client_id": self._client_id,
            "redirect_uri": redirect_uri,
            "state": state,
            "scope": " ".join(SF_SCOPES),
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
        return f"{SF_AUTH_URL}?{urlencode(params)}"

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        payload = {
            "grant_type": "authorization_code",
            "client_id": self._client_id,
            "client_secret": self._client_secret,
            "redirect_uri": redirect_uri,
            "code": code,
        }
        if code_verifier:
            payload["code_verifier"] = code_verifier
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(SF_TOKEN_URL, data=payload)
        if resp.status_code != 200:
            raise ConnectorAuthError(
                self.provider_id, f"Token exchange failed: {resp.text}", resp.status_code
            )
        data = resp.json()
        return ConnectorCredentials(
            access_token=data.get("access_token"),
            refresh_token=data.get("refresh_token"),
            expires_at=datetime.utcnow() + timedelta(hours=2),
            scopes=SF_SCOPES,
            extra={"instance_url": data.get("instance_url")},
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        if not credentials.refresh_token:
            raise ConnectorAuthError(self.provider_id, "No refresh token available")
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                SF_TOKEN_URL,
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
        extra = dict(credentials.extra or {})
        if data.get("instance_url"):
            extra["instance_url"] = data["instance_url"]
        return ConnectorCredentials(
            access_token=data.get("access_token"),
            refresh_token=credentials.refresh_token,
            expires_at=datetime.utcnow() + timedelta(hours=2),
            scopes=credentials.scopes or SF_SCOPES,
            extra=extra,
        )

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        from app.workspace.connectors.crm._credentials import connector_to_crm

        return await self._crm.validate_credentials(connector_to_crm(credentials))

    def _instance_url(self, credentials: ConnectorCredentials) -> str:
        url = (credentials.extra or {}).get("instance_url")
        if not url:
            raise ConnectorError(self.provider_id, "Missing Salesforce instance_url")
        return str(url).rstrip("/")

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        base = self._instance_url(credentials)
        query = f"SELECT Id, FirstName, LastName, Email, Company FROM Lead ORDER BY CreatedDate DESC LIMIT {min(limit, 50)}"
        data = await self._sf_query(credentials, base, query)
        return list(data.get("records") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        base = self._instance_url(credentials)
        limit = min(page_size, 100)
        leads_q = (
            f"SELECT Id, FirstName, LastName, Email, Company, Title, Status "
            f"FROM Lead ORDER BY CreatedDate DESC LIMIT {limit}"
        )
        leads = await self._sf_query(credentials, base, leads_q)
        for rec in leads.get("records") or []:
            name = " ".join(p for p in [rec.get("FirstName"), rec.get("LastName")] if p)
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"lead:{rec.get('Id')}",
                event_type="crm.lead",
                occurred_at=datetime.now(timezone.utc),
                actor_email=rec.get("Email"),
                snippet=(name or rec.get("Email") or "")[:500],
                payload={
                    "record_type": "lead",
                    "company": rec.get("Company"),
                    "title": rec.get("Title"),
                    "status": rec.get("Status"),
                },
            )

        opps_q = (
            f"SELECT Id, Name, StageName, Amount, CloseDate, IsClosed, IsWon "
            f"FROM Opportunity ORDER BY LastModifiedDate DESC LIMIT {limit}"
        )
        opps = await self._sf_query(credentials, base, opps_q)
        for rec in opps.get("records") or []:
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"opportunity:{rec.get('Id')}",
                event_type="crm.opportunity",
                occurred_at=datetime.now(timezone.utc),
                snippet=(rec.get("Name") or "")[:500],
                payload={
                    "record_type": "opportunity",
                    "stage": rec.get("StageName"),
                    "amount": rec.get("Amount"),
                    "close_date": rec.get("CloseDate"),
                    "is_closed": rec.get("IsClosed"),
                    "is_won": rec.get("IsWon"),
                },
            )

    async def _sf_query(self, credentials: ConnectorCredentials, base: str, soql: str) -> dict:
        url = f"{base}/services/data/{SF_API_VERSION}/query"
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                url,
                params={"q": soql},
                headers={"Authorization": f"Bearer {credentials.access_token}"},
            )
        if resp.status_code == 401:
            raise ConnectorAuthError(self.provider_id, "Unauthorized", 401)
        if resp.status_code >= 400:
            raise ConnectorError(self.provider_id, resp.text, resp.status_code)
        return resp.json()
