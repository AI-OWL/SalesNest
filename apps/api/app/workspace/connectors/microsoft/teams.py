"""Microsoft Teams workspace connector — teams, chats, and channel messages."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional

from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorError
from app.workspace.connectors.microsoft.oauth import (
    build_microsoft_oauth_url,
    exchange_microsoft_code,
    microsoft_get_json,
    refresh_microsoft_tokens,
)
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

TEAMS_SCOPES = [
    "Team.ReadBasic.All",
    "Channel.ReadBasic.All",
    "ChannelMessage.Read.All",
    "Chat.Read",
    "Chat.ReadBasic",
    "User.Read",
    "offline_access",
]


class MicrosoftTeamsConnector(BaseWorkspaceConnector):
    def __init__(
        self,
        client_id: str,
        client_secret: str,
        *,
        tenant_id: str = "common",
    ):
        self._client_id = client_id
        self._client_secret = client_secret
        self._tenant_id = tenant_id

    @property
    def provider_id(self) -> str:
        return "microsoft_teams"

    @property
    def display_name(self) -> str:
        return "Microsoft Teams"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "Microsoft OAuth not configured")
        return build_microsoft_oauth_url(
            client_id=self._client_id,
            tenant_id=self._tenant_id,
            redirect_uri=redirect_uri,
            state=state,
            scopes=TEAMS_SCOPES,
            code_challenge=code_challenge,
        )

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        return await exchange_microsoft_code(
            client_id=self._client_id,
            client_secret=self._client_secret,
            tenant_id=self._tenant_id,
            code=code,
            redirect_uri=redirect_uri,
            provider=self.provider_id,
            scopes=TEAMS_SCOPES,
            code_verifier=code_verifier,
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return await refresh_microsoft_tokens(
            client_id=self._client_id,
            client_secret=self._client_secret,
            tenant_id=self._tenant_id,
            credentials=credentials,
            provider=self.provider_id,
        )

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        try:
            await microsoft_get_json(credentials, "/me/chats", params={"$top": 1})
            return True
        except Exception:
            return False

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await microsoft_get_json(
            credentials, "/me/chats", params={"$top": min(limit, 50)}
        )
        return list(data.get("value") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        limit = min(page_size, 50)

        chats_data = await microsoft_get_json(
            credentials, "/me/chats", params={"$top": limit}
        )
        for chat in chats_data.get("value") or []:
            chat_id = chat.get("id")
            if not chat_id:
                continue
            try:
                msgs = await microsoft_get_json(
                    credentials,
                    f"/chats/{chat_id}/messages",
                    params={"$top": limit},
                )
            except Exception:
                continue
            topic = chat.get("topic") or "Teams chat"
            for msg in msgs.get("value") or []:
                body = (msg.get("body") or {}).get("content") or ""
                snippet = _strip_html(body)[:500]
                if not snippet:
                    continue
                sender = (msg.get("from") or {}).get("user") or {}
                occurred = _parse_dt(msg.get("createdDateTime"))
                yield IngestEventV1(
                    provider=self.provider_id,
                    external_id=f"chatmsg:{chat_id}:{msg.get('id')}",
                    event_type="teams.chat_message",
                    occurred_at=occurred,
                    actor_email=sender.get("id"),
                    snippet=snippet,
                    payload={
                        "chat_id": chat_id,
                        "channel_name": topic,
                        "team_name": topic,
                        "message_id": msg.get("id"),
                        "actor_external_id": sender.get("id"),
                        "actor_display_name": sender.get("displayName"),
                        "chat_type": chat.get("chatType"),
                    },
                )

        teams_data = await microsoft_get_json(
            credentials, "/me/joinedTeams", params={"$top": 10}
        )
        for team in teams_data.get("value") or []:
            team_id = team.get("id")
            team_name = team.get("displayName") or "Team"
            if not team_id:
                continue
            try:
                channels = await microsoft_get_json(
                    credentials,
                    f"/teams/{team_id}/channels",
                    params={"$top": 10},
                )
            except Exception:
                continue
            for ch in channels.get("value") or []:
                channel_id = ch.get("id")
                if not channel_id:
                    continue
                try:
                    msgs = await microsoft_get_json(
                        credentials,
                        f"/teams/{team_id}/channels/{channel_id}/messages",
                        params={"$top": min(limit, 25)},
                    )
                except Exception:
                    continue
                ch_name = ch.get("displayName") or team_name
                for msg in msgs.get("value") or []:
                    body = (msg.get("body") or {}).get("content") or ""
                    snippet = _strip_html(body)[:500]
                    if not snippet:
                        continue
                    sender = (msg.get("from") or {}).get("user") or {}
                    occurred = _parse_dt(msg.get("createdDateTime"))
                    yield IngestEventV1(
                        provider=self.provider_id,
                        external_id=f"channelmsg:{team_id}:{channel_id}:{msg.get('id')}",
                        event_type="teams.channel_message",
                        occurred_at=occurred,
                        actor_email=sender.get("id"),
                        snippet=snippet,
                        payload={
                            "team_id": team_id,
                            "team_name": team_name,
                            "channel_id": channel_id,
                            "channel_name": ch_name,
                            "message_id": msg.get("id"),
                            "actor_external_id": sender.get("id"),
                            "actor_display_name": sender.get("displayName"),
                        },
                    )


def _parse_dt(val: Optional[str]) -> datetime:
    if not val:
        return datetime.now(timezone.utc)
    try:
        return datetime.fromisoformat(val.replace("Z", "+00:00"))
    except ValueError:
        return datetime.now(timezone.utc)


def _strip_html(text: str) -> str:
    import re

    return re.sub(r"<[^>]+>", " ", text or "").strip()
