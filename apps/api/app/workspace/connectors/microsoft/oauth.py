"""Microsoft OAuth 2.1 helpers (PKCE) for Outlook and Teams."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import urlencode

import httpx

from app.workspace.connectors.base import ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials

MICROSOFT_TOKEN_URL_TEMPLATE = (
    "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"
)
MICROSOFT_AUTH_URL_TEMPLATE = (
    "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize"
)
GRAPH_BASE = "https://graph.microsoft.com/v1.0"


def build_microsoft_oauth_url(
    *,
    client_id: str,
    tenant_id: str,
    redirect_uri: str,
    state: str,
    scopes: List[str],
    code_challenge: Optional[str] = None,
) -> str:
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": " ".join(scopes),
        "state": state,
        "response_mode": "query",
    }
    if code_challenge:
        params["code_challenge"] = code_challenge
        params["code_challenge_method"] = "S256"
    base = MICROSOFT_AUTH_URL_TEMPLATE.format(tenant=tenant_id)
    return f"{base}?{urlencode(params)}"


async def exchange_microsoft_code(
    *,
    client_id: str,
    client_secret: str,
    tenant_id: str,
    code: str,
    redirect_uri: str,
    provider: str,
    scopes: List[str],
    code_verifier: Optional[str] = None,
) -> ConnectorCredentials:
    payload = {
        "client_id": client_id,
        "client_secret": client_secret,
        "code": code,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
        "scope": " ".join(scopes),
    }
    if code_verifier:
        payload["code_verifier"] = code_verifier

    url = MICROSOFT_TOKEN_URL_TEMPLATE.format(tenant=tenant_id)
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, data=payload)
    if resp.status_code != 200:
        raise ConnectorAuthError(provider, f"Token exchange failed: {resp.text}", resp.status_code)
    data = resp.json()
    expires_at = None
    if data.get("expires_in"):
        expires_at = datetime.utcnow() + timedelta(seconds=int(data["expires_in"]))
    return ConnectorCredentials(
        access_token=data.get("access_token"),
        refresh_token=data.get("refresh_token"),
        expires_at=expires_at,
        token_type=data.get("token_type", "Bearer"),
        scopes=scopes,
    )


async def refresh_microsoft_tokens(
    *,
    client_id: str,
    client_secret: str,
    tenant_id: str,
    credentials: ConnectorCredentials,
    provider: str,
) -> ConnectorCredentials:
    if not credentials.refresh_token:
        raise ConnectorAuthError(provider, "No refresh token available")
    url = MICROSOFT_TOKEN_URL_TEMPLATE.format(tenant=tenant_id)
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            url,
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": credentials.refresh_token,
                "grant_type": "refresh_token",
                "scope": " ".join(credentials.scopes),
            },
        )
    if resp.status_code != 200:
        raise ConnectorAuthError(provider, f"Refresh failed: {resp.text}", resp.status_code)
    data = resp.json()
    expires_at = None
    if data.get("expires_in"):
        expires_at = datetime.utcnow() + timedelta(seconds=int(data["expires_in"]))
    return ConnectorCredentials(
        access_token=data.get("access_token"),
        refresh_token=data.get("refresh_token") or credentials.refresh_token,
        expires_at=expires_at,
        token_type=data.get("token_type", "Bearer"),
        scopes=credentials.scopes,
        extra=credentials.extra,
    )


async def microsoft_get_json(
    credentials: ConnectorCredentials,
    path: str,
    *,
    params: Optional[dict] = None,
    provider: str = "microsoft",
) -> dict:
    url = path if path.startswith("http") else f"{GRAPH_BASE}{path}"
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.get(
            url,
            params=params,
            headers={"Authorization": f"Bearer {credentials.access_token}"},
        )
    if resp.status_code == 401:
        raise ConnectorAuthError(provider, "Unauthorized — token expired or revoked", 401)
    if resp.status_code >= 400:
        raise ConnectorError(provider, resp.text, resp.status_code)
    return resp.json()
