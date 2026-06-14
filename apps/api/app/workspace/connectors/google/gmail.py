"""Google Gmail workspace connector — pull threads for coaching context."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List

from app.workspace.connectors.google._app_base import GoogleAppConnector
from app.workspace.connectors.google.oauth import google_get_json
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

GMAIL_SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
]
GMAIL_MESSAGES_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages"


class GoogleGmailConnector(GoogleAppConnector):
    def __init__(self, client_id: str, client_secret: str):
        super().__init__(
            client_id,
            client_secret,
            provider_id="google_gmail",
            display_name="Gmail",
            scopes=GMAIL_SCOPES,
            validate_url=GMAIL_MESSAGES_URL,
            validate_params={"maxResults": 1},
        )

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await google_get_json(
            credentials,
            GMAIL_MESSAGES_URL,
            params={"maxResults": min(limit, 50)},
            provider=self.provider_id,
        )
        return list(data.get("messages") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        params: Dict[str, Any] = {"maxResults": min(page_size, 100)}
        page_token = cursor.get("page_token")
        if page_token:
            params["pageToken"] = page_token
        q = cursor.get("query")
        if q:
            params["q"] = q

        data = await google_get_json(
            credentials, GMAIL_MESSAGES_URL, params=params, provider=self.provider_id
        )
        for msg_ref in data.get("messages") or []:
            msg_id = msg_ref.get("id")
            if not msg_id:
                continue
            detail = await google_get_json(
                credentials,
                f"{GMAIL_MESSAGES_URL}/{msg_id}",
                params={"format": "metadata", "metadataHeaders": "From,Subject,Date"},
                provider=self.provider_id,
            )
            headers = {
                h["name"].lower(): h["value"]
                for h in (detail.get("payload") or {}).get("headers") or []
            }
            occurred = None
            if headers.get("date"):
                try:
                    from email.utils import parsedate_to_datetime

                    occurred = parsedate_to_datetime(headers["date"])
                except Exception:
                    occurred = datetime.now(timezone.utc)
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=str(msg_id),
                event_type="gmail.message",
                occurred_at=occurred,
                actor_email=headers.get("from"),
                snippet=(detail.get("snippet") or "")[:500],
                payload={
                    "thread_id": detail.get("threadId"),
                    "subject": headers.get("subject"),
                    "label_ids": detail.get("labelIds") or [],
                    "next_page_token": data.get("nextPageToken"),
                },
            )
