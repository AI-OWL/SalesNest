"""Slack workspace connector — pull channel messages for coaching context."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional

from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorError
from app.workspace.connectors.slack.oauth import (
    build_slack_oauth_url,
    exchange_slack_code,
    slack_get_json,
)
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

logger = logging.getLogger(__name__)

SLACK_SCOPES = [
    "channels:history",
    "channels:read",
    "groups:history",
    "groups:read",
    "users:read",
]


class SlackConnector(BaseWorkspaceConnector):
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret

    @property
    def provider_id(self) -> str:
        return "slack"

    @property
    def display_name(self) -> str:
        return "Slack"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(self, state: str, redirect_uri: str, **kwargs) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "Slack OAuth not configured")
        return build_slack_oauth_url(
            client_id=self._client_id,
            redirect_uri=redirect_uri,
            state=state,
            scopes=SLACK_SCOPES,
        )

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        return await exchange_slack_code(
            client_id=self._client_id,
            client_secret=self._client_secret,
            code=code,
            redirect_uri=redirect_uri,
            provider=self.provider_id,
            scopes=SLACK_SCOPES,
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return credentials

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        try:
            await slack_get_json(credentials, "auth.test")
            return True
        except Exception:
            return False

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await slack_get_json(
            credentials,
            "conversations.list",
            params={"limit": min(limit, 50), "types": "public_channel,private_channel"},
        )
        return list(data.get("channels") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        list_params = {"limit": 20, "types": "public_channel,private_channel"}
        logger.info("Slack sync starting conversations.list params=%s", list_params)
        channels = await slack_get_json(
            credentials,
            "conversations.list",
            params=list_params,
        )
        channel_rows = channels.get("channels") or []
        logger.info("Slack sync conversations.list returned %s channels", len(channel_rows))
        for ch in channel_rows:
            channel_id = ch.get("id")
            if not channel_id:
                continue
            if not ch.get("is_member"):
                logger.info(
                    "Slack sync skipped channel=%s name=%s (bot not in channel — invite the app with /invite)",
                    channel_id,
                    ch.get("name"),
                )
                continue
            oldest = cursor.get(f"oldest:{channel_id}")
            params: Dict[str, Any] = {
                "channel": channel_id,
                "limit": min(page_size, 100),
            }
            if oldest:
                params["oldest"] = oldest
            try:
                history = await slack_get_json(credentials, "conversations.history", params=params)
            except Exception as exc:
                logger.warning(
                    "Slack sync skipped channel=%s name=%s error=%s",
                    channel_id,
                    ch.get("name"),
                    exc,
                )
                continue
            for msg in history.get("messages") or []:
                ts = msg.get("ts")
                occurred = None
                if ts:
                    try:
                        occurred = datetime.fromtimestamp(float(ts), tz=timezone.utc)
                    except ValueError:
                        occurred = datetime.now(timezone.utc)
                yield IngestEventV1(
                    provider=self.provider_id,
                    external_id=f"{channel_id}:{ts}",
                    event_type="slack.message",
                    occurred_at=occurred,
                    actor_email=msg.get("user"),
                    snippet=(msg.get("text") or "")[:500],
                    payload={
                        "channel_id": channel_id,
                        "channel_name": ch.get("name"),
                        "thread_ts": msg.get("thread_ts"),
                        "actor_external_id": msg.get("user"),
                        "latest_ts": (
                            history.get("messages", [{}])[0].get("ts")
                            if history.get("messages")
                            else None
                        ),
                    },
                )
