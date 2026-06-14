"""Slack OAuth v2 helpers."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import urlencode

import httpx

from app.workspace.connectors.base import ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials

SLACK_AUTH_URL = "https://slack.com/oauth/v2/authorize"
SLACK_TOKEN_URL = "https://slack.com/api/oauth.v2.access"


def build_slack_oauth_url(
    *,
    client_id: str,
    redirect_uri: str,
    state: str,
    scopes: List[str],
) -> str:
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": ",".join(scopes),
        "state": state,
    }
    return f"{SLACK_AUTH_URL}?{urlencode(params)}"


async def exchange_slack_code(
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
            SLACK_TOKEN_URL,
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "redirect_uri": redirect_uri,
            },
        )
    if resp.status_code != 200:
        raise ConnectorAuthError(provider, f"Token exchange failed: {resp.text}", resp.status_code)
    data = resp.json()
    if not data.get("ok"):
        raise ConnectorAuthError(provider, data.get("error", "Slack OAuth failed"))
    authed = data.get("authed_user") or {}
    team = data.get("team") or {}
    expires_at = None
    if authed.get("expires_in"):
        expires_at = datetime.utcnow() + timedelta(seconds=int(authed["expires_in"]))
    return ConnectorCredentials(
        access_token=authed.get("access_token") or data.get("access_token"),
        refresh_token=authed.get("refresh_token"),
        expires_at=expires_at,
        token_type="Bearer",
        scopes=scopes,
        extra={"team_id": team.get("id"), "team_name": team.get("name")},
    )


async def slack_get_json(
    credentials: ConnectorCredentials,
    method: str,
    *,
    params: Optional[dict] = None,
    provider: str = "slack",
) -> dict:
    url = f"https://slack.com/api/{method}"
    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.get(
            url,
            params=params,
            headers={"Authorization": f"Bearer {credentials.access_token}"},
        )
    if resp.status_code == 401:
        raise ConnectorAuthError(provider, "Unauthorized — token expired or revoked", 401)
    data = resp.json()
    if not data.get("ok"):
        raise ConnectorError(provider, data.get("error", resp.text), resp.status_code)
    return data
