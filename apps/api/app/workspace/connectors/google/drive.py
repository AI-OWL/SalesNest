"""
Google Drive workspace connector — pull, search (MCP), optional push via changes API.
"""

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List, Optional

from app.workspace.connectors.base import BaseWorkspaceConnector, ConnectorError
from app.workspace.connectors.google.oauth import (
    build_google_oauth_url,
    exchange_google_code,
    google_get_json,
    refresh_google_tokens,
)
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

DRIVE_SCOPES = [
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
]
DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files"


class GoogleDriveConnector(BaseWorkspaceConnector):
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret

    @property
    def provider_id(self) -> str:
        return "google_drive"

    @property
    def display_name(self) -> str:
        return "Google Drive"

    def is_configured(self) -> bool:
        return bool(self._client_id and self._client_secret)

    def get_oauth_url(
        self, state: str, redirect_uri: str, *, code_challenge: Optional[str] = None
    ) -> str:
        if not self.is_configured():
            raise ConnectorError(self.provider_id, "Google OAuth not configured")
        return build_google_oauth_url(
            client_id=self._client_id,
            redirect_uri=redirect_uri,
            state=state,
            scopes=DRIVE_SCOPES,
            code_challenge=code_challenge,
        )

    async def exchange_code(
        self,
        code: str,
        redirect_uri: str,
        *,
        code_verifier: Optional[str] = None,
    ) -> ConnectorCredentials:
        return await exchange_google_code(
            client_id=self._client_id,
            client_secret=self._client_secret,
            code=code,
            redirect_uri=redirect_uri,
            provider=self.provider_id,
            scopes=DRIVE_SCOPES,
            code_verifier=code_verifier,
        )

    async def refresh_credentials(self, credentials: ConnectorCredentials) -> ConnectorCredentials:
        return await refresh_google_tokens(
            client_id=self._client_id,
            client_secret=self._client_secret,
            credentials=credentials,
            provider=self.provider_id,
        )

    async def validate_credentials(self, credentials: ConnectorCredentials) -> bool:
        try:
            await google_get_json(
                credentials,
                DRIVE_FILES_URL,
                params={"pageSize": 1, "fields": "files(id)"},
                provider=self.provider_id,
            )
            return True
        except Exception:
            return False

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await google_get_json(
            credentials,
            DRIVE_FILES_URL,
            params={
                "pageSize": min(limit, 100),
                "fields": "files(id,name,mimeType,modifiedTime,webViewLink)",
                "orderBy": "modifiedTime desc",
            },
            provider=self.provider_id,
        )
        return list(data.get("files") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        params: Dict[str, Any] = {
            "pageSize": min(page_size, 100),
            "fields": "nextPageToken,files(id,name,mimeType,modifiedTime,owners,webViewLink)",
            "orderBy": "modifiedTime desc",
        }
        page_token = cursor.get("page_token")
        if page_token:
            params["pageToken"] = page_token

        modified_after = cursor.get("modified_after")
        if modified_after:
            params["q"] = f"modifiedTime > '{modified_after}'"

        data = await google_get_json(
            credentials, DRIVE_FILES_URL, params=params, provider=self.provider_id
        )
        for f in data.get("files") or []:
            modified = f.get("modifiedTime")
            occurred = None
            if modified:
                try:
                    occurred = datetime.fromisoformat(modified.replace("Z", "+00:00"))
                except ValueError:
                    occurred = datetime.now(timezone.utc)
            owners = f.get("owners") or []
            actor = owners[0].get("emailAddress") if owners else None
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=str(f["id"]),
                event_type="drive.file_modified",
                occurred_at=occurred,
                actor_email=actor,
                snippet=(f.get("name") or "")[:500],
                payload={
                    "mime_type": f.get("mimeType"),
                    "web_view_link": f.get("webViewLink"),
                    "next_page_token": data.get("nextPageToken"),
                },
            )

    async def parse_webhook(
        self, payload: Dict[str, Any], headers: Dict[str, str]
    ) -> List[IngestEventV1]:
        resource_id = headers.get("x-goog-resource-id") or headers.get("X-Goog-Resource-Id")
        if not resource_id:
            return []
        return [
            IngestEventV1(
                provider=self.provider_id,
                external_id=f"push:{resource_id}:{payload.get('messageNumber', '')}",
                event_type="drive.push_notification",
                payload=payload,
            )
        ]

    async def search(
        self,
        credentials: ConnectorCredentials,
        query: str,
        *,
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        q = f"fullText contains '{query.replace(chr(39), '')}'" if query else None
        params: Dict[str, Any] = {
            "pageSize": min(limit, 50),
            "fields": "files(id,name,mimeType,modifiedTime,webViewLink)",
        }
        if q:
            params["q"] = q
        data = await google_get_json(
            credentials, DRIVE_FILES_URL, params=params, provider=self.provider_id
        )
        return list(data.get("files") or [])
