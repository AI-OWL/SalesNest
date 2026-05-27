"""Microsoft OAuth + Graph API client for Outlook and Teams ingestion."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx

GRAPH_BASE = "https://graph.microsoft.com/v1.0"
MS_AUTH_BASE = "https://login.microsoftonline.com"


class MicrosoftWorkplaceClient:
    def __init__(self, access_token: str):
        self._token = access_token

    @property
    def _headers(self) -> Dict[str, str]:
        return {"Authorization": f"Bearer {self._token}"}

    @staticmethod
    def build_oauth_url(
        *,
        client_id: str,
        redirect_uri: str,
        state: str,
        scopes: List[str],
        tenant: str = "common",
    ) -> str:
        query = urlencode(
            {
                "client_id": client_id,
                "response_type": "code",
                "redirect_uri": redirect_uri,
                "response_mode": "query",
                "scope": " ".join(scopes),
                "state": state,
            }
        )
        return f"{MS_AUTH_BASE}/{tenant}/oauth2/v2.0/authorize?{query}"

    @staticmethod
    async def exchange_code(
        *,
        client_id: str,
        client_secret: str,
        code: str,
        redirect_uri: str,
        tenant: str = "common",
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(
                f"{MS_AUTH_BASE}/{tenant}/oauth2/v2.0/token",
                data={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            r.raise_for_status()
            return r.json()

    async def list_mail_folders(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(f"{GRAPH_BASE}/me/mailFolders", headers=self._headers)
            r.raise_for_status()
            return list((r.json().get("value") or []))

    @staticmethod
    async def refresh_access_token(
        *,
        client_id: str,
        client_secret: str,
        refresh_token: str,
        tenant: str = "common",
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(
                f"{MS_AUTH_BASE}/{tenant}/oauth2/v2.0/token",
                data={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "refresh_token": refresh_token,
                    "grant_type": "refresh_token",
                },
            )
            r.raise_for_status()
            data = r.json()
            return {
                "access_token": data.get("access_token"),
                "expires_in": data.get("expires_in"),
                "scope": data.get("scope"),
                "refresh_token": data.get("refresh_token") or refresh_token,
            }

    async def list_mail_messages(
        self,
        *,
        folder_id: str,
        top: int = 50,
        skip_token: Optional[str] = None,
        received_after: Optional[datetime] = None,
    ) -> Dict[str, Any]:
        url = f"{GRAPH_BASE}/me/mailFolders/{folder_id}/messages"
        params: Dict[str, Any] = {
            "$top": top,
            "$orderby": "receivedDateTime desc",
            "$select": "id,subject,bodyPreview,from,receivedDateTime,conversationId,webLink",
        }
        if received_after is not None:
            ts = received_after.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            params["$filter"] = f"receivedDateTime ge {ts}"
        if skip_token:
            url = skip_token
            params = {}
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(url, headers=self._headers, params=params)
            r.raise_for_status()
            return r.json()

    async def list_teams(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(f"{GRAPH_BASE}/me/joinedTeams", headers=self._headers)
            r.raise_for_status()
            return list((r.json().get("value") or []))

    async def list_team_channels(self, team_id: str) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(f"{GRAPH_BASE}/teams/{team_id}/channels", headers=self._headers)
            r.raise_for_status()
            return list((r.json().get("value") or []))

    async def list_channel_messages(
        self,
        *,
        team_id: str,
        channel_id: str,
        top: int = 50,
        skip_token: Optional[str] = None,
    ) -> Dict[str, Any]:
        url = f"{GRAPH_BASE}/teams/{team_id}/channels/{channel_id}/messages"
        params: Dict[str, Any] = {"$top": top}
        if skip_token:
            url = skip_token
            params = {}
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(url, headers=self._headers, params=params)
            r.raise_for_status()
            return r.json()

    def normalize_outlook_message(self, msg: Dict[str, Any], *, folder_id: str, folder_name: str) -> Dict[str, Any]:
        from_obj = (msg.get("from") or {}).get("emailAddress") or {}
        email = from_obj.get("address")
        name = from_obj.get("name") or email
        occurred_raw = msg.get("receivedDateTime")
        occurred = datetime.now(timezone.utc)
        if occurred_raw:
            occurred = datetime.fromisoformat(str(occurred_raw).replace("Z", "+00:00"))
        subject = str(msg.get("subject") or "")
        preview = str(msg.get("bodyPreview") or "")
        text = f"Subject: {subject}\n\n{preview}".strip()
        return {
            "provider": "outlook",
            "external_id": str(msg.get("id")),
            "thread_id": str(msg.get("conversationId") or msg.get("id")),
            "channel_id": folder_id,
            "channel_name": folder_name,
            "author_external_id": email,
            "author_email": email,
            "author_display_name": name,
            "event_type": "message",
            "occurred_at": occurred,
            "body_text": text,
            "metadata_json": {
                "subject": subject,
                "permalink": msg.get("webLink"),
            },
        }

    def normalize_teams_message(
        self,
        msg: Dict[str, Any],
        *,
        team_id: str,
        channel_id: str,
        channel_name: str,
    ) -> Dict[str, Any]:
        from_obj = (msg.get("from") or {}).get("user") or {}
        email = from_obj.get("email") or from_obj.get("userPrincipalName")
        name = from_obj.get("displayName") or email
        body = (((msg.get("body") or {}).get("content")) or "")[:8000]
        occurred_raw = msg.get("createdDateTime")
        occurred = datetime.now(timezone.utc)
        if occurred_raw:
            occurred = datetime.fromisoformat(str(occurred_raw).replace("Z", "+00:00"))
        return {
            "provider": "teams",
            "external_id": str(msg.get("id")),
            "thread_id": str(msg.get("replyToId") or msg.get("id")),
            "channel_id": f"{team_id}:{channel_id}",
            "channel_name": channel_name,
            "author_external_id": from_obj.get("id"),
            "author_email": email,
            "author_display_name": name,
            "event_type": "message",
            "occurred_at": occurred,
            "body_text": body,
            "metadata_json": {
                "team_id": team_id,
                "channel_id": channel_id,
                "permalink": msg.get("webUrl"),
            },
        }
