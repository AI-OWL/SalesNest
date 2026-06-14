"""Microsoft Teams workspace connector — pull chats and team activity via Graph."""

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

TEAMS_SCOPES = ["Team.ReadBasic.All", "Chat.Read", "User.Read", "offline_access"]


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
            await microsoft_get_json(credentials, "/me/joinedTeams", params={"$top": 1})
            return True
        except Exception:
            return False

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await microsoft_get_json(
            credentials, "/me/joinedTeams", params={"$top": min(limit, 50)}
        )
        return list(data.get("value") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        teams_data = await microsoft_get_json(
            credentials, "/me/joinedTeams", params={"$top": min(page_size, 50)}
        )
        for team in teams_data.get("value") or []:
            team_id = team.get("id")
            if not team_id:
                continue
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"team:{team_id}",
                event_type="teams.team_joined",
                occurred_at=datetime.now(timezone.utc),
                snippet=(team.get("displayName") or "")[:500],
                payload={
                    "team_id": team_id,
                    "description": team.get("description"),
                    "web_url": team.get("webUrl"),
                },
            )

        chats_data = await microsoft_get_json(
            credentials, "/me/chats", params={"$top": min(page_size, 50)}
        )
        for chat in chats_data.get("value") or []:
            chat_id = chat.get("id")
            if not chat_id:
                continue
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=f"chat:{chat_id}",
                event_type="teams.chat",
                occurred_at=datetime.now(timezone.utc),
                snippet=(chat.get("topic") or "Teams chat")[:500],
                payload={
                    "chat_id": chat_id,
                    "chat_type": chat.get("chatType"),
                    "web_url": chat.get("webUrl"),
                },
            )
