"""Shared Google OAuth2 helpers (Drive, Gmail reuse same token endpoint)."""

from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import urlencode

import httpx

from app.workspace.connectors.base import ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"


def build_google_oauth_url(
    *,
    client_id: str,
    redirect_uri: str,
    state: str,
    scopes: List[str],
) -> str:
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": " ".join(scopes),
        "state": state,
        "access_type": "offline",
        "prompt": "consent",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_google_code(
    *,
    client_id: str,
    client_secret: str,
    code: str,
    redirect_uri: str,
    provider: str,
    scopes: List[str],
) -> ConnectorCredentials:
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
        )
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


async def refresh_google_tokens(
    *,
    client_id: str,
    client_secret: str,
    credentials: ConnectorCredentials,
    provider: str,
) -> ConnectorCredentials:
    if not credentials.refresh_token:
        raise ConnectorAuthError(provider, "No refresh token available")
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "refresh_token": credentials.refresh_token,
                "grant_type": "refresh_token",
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
        refresh_token=credentials.refresh_token,
        expires_at=expires_at,
        token_type=data.get("token_type", "Bearer"),
        scopes=credentials.scopes,
        extra=credentials.extra,
    )


async def google_get_json(
    credentials: ConnectorCredentials,
    url: str,
    *,
    params: Optional[dict] = None,
    provider: str = "google",
) -> dict:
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
