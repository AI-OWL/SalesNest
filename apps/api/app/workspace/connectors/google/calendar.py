"""Google Calendar workspace connector — pull events for coaching context."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, AsyncIterator, Dict, List

from app.workspace.connectors.google._app_base import GoogleAppConnector
from app.workspace.connectors.google.oauth import google_get_json
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

CALENDAR_SCOPES = [
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
]
CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


class GoogleCalendarConnector(GoogleAppConnector):
    def __init__(self, client_id: str, client_secret: str):
        super().__init__(
            client_id,
            client_secret,
            provider_id="google_calendar",
            display_name="Google Calendar",
            scopes=CALENDAR_SCOPES,
            validate_url=CALENDAR_EVENTS_URL,
            validate_params={"maxResults": 1, "singleEvents": True, "orderBy": "startTime"},
        )

    async def list_resources(
        self, credentials: ConnectorCredentials, limit: int = 50
    ) -> List[Dict[str, Any]]:
        data = await google_get_json(
            credentials,
            CALENDAR_EVENTS_URL,
            params={
                "maxResults": min(limit, 50),
                "singleEvents": True,
                "orderBy": "startTime",
            },
            provider=self.provider_id,
        )
        return list(data.get("items") or [])

    async def fetch_events_since(
        self,
        credentials: ConnectorCredentials,
        cursor: Dict[str, Any],
        *,
        page_size: int = 100,
    ) -> AsyncIterator[IngestEventV1]:
        params: Dict[str, Any] = {
            "maxResults": min(page_size, 100),
            "singleEvents": True,
            "orderBy": "startTime",
        }
        page_token = cursor.get("page_token")
        if page_token:
            params["pageToken"] = page_token
        time_min = cursor.get("time_min")
        if time_min:
            params["timeMin"] = time_min

        data = await google_get_json(
            credentials, CALENDAR_EVENTS_URL, params=params, provider=self.provider_id
        )
        for ev in data.get("items") or []:
            start = (ev.get("start") or {}).get("dateTime") or (ev.get("start") or {}).get("date")
            occurred = None
            if start:
                try:
                    occurred = datetime.fromisoformat(start.replace("Z", "+00:00"))
                except ValueError:
                    occurred = datetime.now(timezone.utc)
            organizer = (ev.get("organizer") or {}).get("email")
            yield IngestEventV1(
                provider=self.provider_id,
                external_id=str(ev.get("id", "")),
                event_type="calendar.event",
                occurred_at=occurred,
                actor_email=organizer,
                snippet=(ev.get("summary") or "")[:500],
                payload={
                    "status": ev.get("status"),
                    "html_link": ev.get("htmlLink"),
                    "attendees": [
                        a.get("email") for a in (ev.get("attendees") or []) if a.get("email")
                    ],
                    "next_page_token": data.get("nextPageToken"),
                },
            )
