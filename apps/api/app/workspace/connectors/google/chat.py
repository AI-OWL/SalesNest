"""Google Chat workspace connector — pull spaces and messages."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List

from app.workspace.connectors.google._app_base import GoogleAppConnector
from app.workspace.connectors.google.oauth import google_get_json
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

CHAT_SCOPES = [
    "https://www.googleapis.com/auth/chat.spaces.readonly",
    "https://www.googleapis.com/auth/chat.messages.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
]
CHAT_SPACES_URL = "https://chat.googleapis.com/v1/spaces"


class GoogleChatConnector(GoogleAppConnector):
    def __init__(self, client_id: str, client_secret: str):
        super().__init__(
            client_id,
            client_secret,
            provider_id="google_chat",
            display_name="Google Chat",
            scopes=CHAT_SCOPES,
            validate_url=CHAT_SPACES_URL,
            validate_params={"pageSize": 1},
        )

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await google_get_json(
            credentials,
            CHAT_SPACES_URL,
            params={"pageSize": min(limit, 50)},
            provider=self.provider_id,
        )
        return list(data.get("spaces") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        spaces_data = await google_get_json(
            credentials,
            CHAT_SPACES_URL,
            params={"pageSize": min(page_size, 50)},
            provider=self.provider_id,
        )
        for space in spaces_data.get("spaces") or []:
            space_name = space.get("name")
            if not space_name:
                continue
            messages_url = f"https://chat.googleapis.com/v1/{space_name}/messages"
            msg_params: Dict[str, Any] = {"pageSize": min(page_size, 50)}
            page_token = cursor.get(f"page_token:{space_name}")
            if page_token:
                msg_params["pageToken"] = page_token
            try:
                msgs = await google_get_json(
                    credentials, messages_url, params=msg_params, provider=self.provider_id
                )
            except Exception:
                continue
            for msg in msgs.get("messages") or []:
                create_time = msg.get("createTime")
                occurred = None
                if create_time:
                    try:
                        occurred = datetime.fromisoformat(create_time.replace("Z", "+00:00"))
                    except ValueError:
                        occurred = datetime.now(timezone.utc)
                sender = (msg.get("sender") or {})
                sender_name = sender.get("displayName") or sender.get("name")
                text = (msg.get("text") or "")[:500]
                yield IngestEventV1(
                    provider=self.provider_id,
                    external_id=str(msg.get("name", "")),
                    event_type="chat.message",
                    occurred_at=occurred,
                    actor_email=sender_name,
                    snippet=text,
                    payload={
                        "space": space_name,
                        "space_display_name": space.get("displayName"),
                        "channel_name": space.get("displayName"),
                        "thread": msg.get("thread"),
                        "actor_external_id": sender_name,
                        "actor_display_name": sender.get("displayName"),
                        "message_id": msg.get("name"),
                        "next_page_token": msgs.get("nextPageToken"),
                    },
                )
