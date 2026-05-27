"""Google OAuth + Gmail API client for workplace ingestion."""

from __future__ import annotations

import base64
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode

import httpx

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_API = "https://gmail.googleapis.com/gmail/v1"


class GoogleWorkplaceClient:
    def __init__(self, access_token: str):
        self._token = access_token

    @property
    def _headers(self) -> Dict[str, str]:
        return {"Authorization": f"Bearer {self._token}"}

    @staticmethod
    async def exchange_code(
        *,
        client_id: str,
        client_secret: str,
        code: str,
        redirect_uri: str,
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "code": code,
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            r.raise_for_status()
            return r.json()

    @staticmethod
    async def refresh_access_token(
        *,
        client_id: str,
        client_secret: str,
        refresh_token: str,
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(
                GOOGLE_TOKEN_URL,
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
                "refresh_token": refresh_token,
            }

    @staticmethod
    def build_oauth_url(
        *,
        client_id: str,
        redirect_uri: str,
        state: str,
        scopes: List[str],
    ) -> str:
        query = urlencode(
            {
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "response_type": "code",
                "access_type": "offline",
                "prompt": "consent",
                "scope": " ".join(scopes),
                "state": state,
            }
        )
        return f"{GOOGLE_AUTH_URL}?{query}"

    async def list_labels(self) -> List[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(
                f"{GMAIL_API}/users/me/labels",
                headers=self._headers,
            )
            r.raise_for_status()
            data = r.json()
            return list(data.get("labels") or [])

    async def list_messages(
        self,
        *,
        label_id: str,
        page_token: Optional[str] = None,
        max_results: int = 100,
        query: Optional[str] = None,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {"labelIds": label_id, "maxResults": max_results}
        if page_token:
            params["pageToken"] = page_token
        if query:
            params["q"] = query
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(
                f"{GMAIL_API}/users/me/messages",
                headers=self._headers,
                params=params,
            )
            r.raise_for_status()
            return r.json()

    async def get_message(self, message_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(
                f"{GMAIL_API}/users/me/messages/{message_id}",
                headers=self._headers,
                params={"format": "full"},
            )
            r.raise_for_status()
            return r.json()

    def normalize_message(
        self,
        *,
        provider: str,
        label_id: str,
        label_name: str,
        msg: Dict[str, Any],
        full: Dict[str, Any],
    ) -> Dict[str, Any]:
        headers = {h.get("name", "").lower(): h.get("value", "") for h in (full.get("payload") or {}).get("headers") or []}
        from_email = headers.get("from", "")
        subject = headers.get("subject", "")
        body = _extract_body(full.get("payload") or {})
        thread_id = str(full.get("threadId") or msg.get("threadId") or full.get("id") or "")
        internal_ms = int(full.get("internalDate") or 0)
        occurred = (
            datetime.fromtimestamp(internal_ms / 1000.0, tz=timezone.utc)
            if internal_ms
            else datetime.now(timezone.utc)
        )
        snippet = str(full.get("snippet") or body or "")[:500]
        text = f"Subject: {subject}\n\n{body or snippet}".strip()
        return {
            "provider": provider,
            "external_id": str(full.get("id") or msg.get("id")),
            "thread_id": thread_id,
            "channel_id": label_id,
            "channel_name": label_name,
            "author_external_id": from_email,
            "author_email": _parse_email(from_email),
            "author_display_name": from_email,
            "event_type": "message",
            "occurred_at": occurred,
            "body_text": text,
            "metadata_json": {
                "subject": subject,
                "label_id": label_id,
                "permalink": None,
            },
        }


def _parse_email(from_header: str) -> Optional[str]:
    if "<" in from_header and ">" in from_header:
        return from_header.split("<", 1)[1].split(">", 1)[0].strip()
    if "@" in from_header:
        return from_header.strip()
    return None


def _extract_body(payload: Dict[str, Any]) -> str:
    mime = payload.get("mimeType") or ""
    body_data = (payload.get("body") or {}).get("data")
    if body_data and mime.startswith("text/"):
        try:
            raw = base64.urlsafe_b64decode(body_data + "==")
            return raw.decode("utf-8", errors="ignore").strip()
        except Exception:
            pass
    parts = payload.get("parts") or []
    for part in parts:
        text = _extract_body(part)
        if text:
            return text
    return ""
