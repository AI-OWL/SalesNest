"""Minimal Slack Web API client for workplace ingestion."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx


def _to_datetime(ts: str) -> datetime:
    try:
        return datetime.fromtimestamp(float(ts), tz=timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)


class SlackClient:
    API_BASE = "https://slack.com/api"

    def __init__(self, access_token: str):
        self._token = access_token

    @property
    def _headers(self) -> Dict[str, str]:
        return {"Authorization": f"Bearer {self._token}", "Content-Type": "application/json"}

    async def _post(self, endpoint: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(f"{self.API_BASE}/{endpoint}", headers=self._headers, json=payload)
            r.raise_for_status()
            data = r.json()
            if not data.get("ok"):
                raise ValueError(f"Slack API {endpoint} failed: {data.get('error', 'unknown_error')}")
            return data

    async def exchange_code(
        self,
        *,
        client_id: str,
        client_secret: str,
        code: str,
        redirect_uri: str,
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(
                "https://slack.com/api/oauth.v2.access",
                data={
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                },
            )
            r.raise_for_status()
            data = r.json()
            if not data.get("ok"):
                raise ValueError(f"Slack OAuth exchange failed: {data.get('error', 'unknown_error')}")
            return data

    async def list_channels(self, *, cursor: Optional[str] = None, limit: int = 200) -> Dict[str, Any]:
        payload: Dict[str, Any] = {"limit": limit, "exclude_archived": True}
        if cursor:
            payload["cursor"] = cursor
        return await self._post("conversations.list", payload)

    async def list_channel_messages(
        self,
        *,
        channel_id: str,
        oldest_ts: Optional[str] = None,
        cursor: Optional[str] = None,
        limit: int = 200,
    ) -> Dict[str, Any]:
        payload: Dict[str, Any] = {"channel": channel_id, "limit": limit}
        if oldest_ts:
            payload["oldest"] = oldest_ts
        if cursor:
            payload["cursor"] = cursor
        return await self._post("conversations.history", payload)

    async def list_thread_replies(self, *, channel_id: str, thread_ts: str, limit: int = 200) -> Dict[str, Any]:
        return await self._post(
            "conversations.replies",
            {"channel": channel_id, "ts": thread_ts, "limit": limit},
        )

    async def resolve_user(self, user_id: str) -> Dict[str, Any]:
        return await self._post("users.info", {"user": user_id})

    async def permalink(self, *, channel_id: str, message_ts: str) -> Optional[str]:
        try:
            data = await self._post("chat.getPermalink", {"channel": channel_id, "message_ts": message_ts})
            return data.get("permalink")
        except Exception:
            return None

    def normalize_event(
        self,
        *,
        provider_message: Dict[str, Any],
        channel_id: str,
        channel_name: str,
        user_email: Optional[str] = None,
        user_display_name: Optional[str] = None,
        permalink: Optional[str] = None,
    ) -> Dict[str, Any]:
        ts = str(provider_message.get("ts") or "")
        thread_ts = str(provider_message.get("thread_ts") or ts or "")
        event_type = "thread_reply" if thread_ts and thread_ts != ts else "message"
        user_id = provider_message.get("user")
        text = str(provider_message.get("text") or "")
        return {
            "provider": "slack",
            "external_id": f"{channel_id}:{ts}",
            "thread_id": f"{channel_id}:{thread_ts}" if thread_ts else f"{channel_id}:{ts}",
            "channel_id": channel_id,
            "channel_name": channel_name or channel_id,
            "author_external_id": str(user_id) if user_id else None,
            "author_email": user_email,
            "author_display_name": user_display_name,
            "event_type": event_type,
            "occurred_at": _to_datetime(ts),
            "body_text": text,
            "metadata_json": {
                "ts": ts,
                "thread_ts": thread_ts,
                "subtype": provider_message.get("subtype"),
                "permalink": permalink,
                "raw_reactions": provider_message.get("reactions") or [],
            },
        }

