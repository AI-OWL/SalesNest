"""Poll Google Calendar and auto-schedule Recall bots for upcoming Meet calls."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.call_capture.bot.google_meet_links import (
    event_is_actionable,
    extract_google_meet_url,
    parse_event_datetime,
)
from app.call_capture.bot.session_scheduling import schedule_recall_for_session
from app.call_capture.connectors.env import CallCaptureConnectorEnv
from app.call_capture.connectors.registry import get_call_capture_connector
from app.call_capture.sessions.repository import UnifiedSessionRepository
from app.config import settings
from app.features.call_capture.data import CallCaptureData
from app.models.call_capture import CallCaptureConnection
from app.workspace.connectors.google.oauth import google_get_json
from app.workspace.contracts import ConnectorCredentials

logger = logging.getLogger(__name__)

CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo"
JOIN_LEAD_TIME = timedelta(minutes=1)


class GoogleMeetCalendarScheduler:
    def __init__(self) -> None:
        self.data = CallCaptureData()
        self.sessions = UnifiedSessionRepository()
        self._env = CallCaptureConnectorEnv.from_settings()

    async def run_poll_cycle(self) -> Dict[str, Any]:
        connections = self.data.list_auto_join_google_meet_connections()
        if not connections:
            return {"connections": 0, "scheduled": 0, "skipped": 0, "errors": 0}

        scheduled = 0
        skipped = 0
        errors = 0

        for conn in connections:
            try:
                result = await self._poll_connection(conn)
                scheduled += result.get("scheduled", 0)
                skipped += result.get("skipped", 0)
            except Exception:
                errors += 1
                logger.exception(
                    "calendar scheduler failed profile=%s org=%s",
                    conn.profile_id,
                    conn.organization_id,
                )
                self.data.set_connection_last_error(
                    organization_id=conn.organization_id,
                    profile_id=conn.profile_id,
                    provider="google_meet",
                    error="Calendar sync failed — check Google connection",
                )

        summary = {
            "connections": len(connections),
            "scheduled": scheduled,
            "skipped": skipped,
            "errors": errors,
        }
        if scheduled or errors:
            logger.info("calendar scheduler cycle: %s", summary)
        return summary

    async def _poll_connection(self, conn: CallCaptureConnection) -> Dict[str, int]:
        credentials = self.data.load_credentials(conn)
        if not credentials:
            return {"scheduled": 0, "skipped": 0}

        credentials = await self._ensure_fresh_credentials(conn, credentials)
        rep_email = await self._resolve_rep_email(conn, credentials)

        now = datetime.now(timezone.utc)
        lookahead = timedelta(hours=max(1, int(settings.CALL_CAPTURE_CALENDAR_LOOKAHEAD_HOURS)))
        events = await self._fetch_upcoming_events(credentials, now, now + lookahead)

        scheduled = 0
        skipped = 0

        for event in events:
            outcome = await self._maybe_schedule_event(conn, event, rep_email=rep_email, now=now)
            if outcome == "scheduled":
                scheduled += 1
            else:
                skipped += 1

        self.data.clear_connection_last_error(
            organization_id=conn.organization_id,
            profile_id=conn.profile_id,
            provider="google_meet",
        )
        return {"scheduled": scheduled, "skipped": skipped}

    async def _ensure_fresh_credentials(
        self,
        conn: CallCaptureConnection,
        credentials: ConnectorCredentials,
    ) -> ConnectorCredentials:
        connector = get_call_capture_connector("google_meet", self._env)
        if not connector:
            return credentials

        buffer = timedelta(seconds=int(settings.WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS))
        expires = credentials.expires_at
        if expires and expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if expires and expires <= datetime.now(timezone.utc) + buffer:
            refreshed = await connector.refresh_credentials(credentials)
            self.data.update_connection_credentials(
                organization_id=conn.organization_id,
                profile_id=conn.profile_id,
                provider="google_meet",
                credentials=refreshed,
            )
            return refreshed
        return credentials

    async def _fetch_upcoming_events(
        self,
        credentials: ConnectorCredentials,
        time_min: datetime,
        time_max: datetime,
    ) -> List[Dict[str, Any]]:
        params = {
            "singleEvents": True,
            "orderBy": "startTime",
            "timeMin": time_min.astimezone(timezone.utc).isoformat(),
            "timeMax": time_max.astimezone(timezone.utc).isoformat(),
            "maxResults": 50,
        }
        data = await google_get_json(
            credentials,
            CALENDAR_EVENTS_URL,
            params=params,
            provider="google_meet",
        )
        return list(data.get("items") or [])

    async def _maybe_schedule_event(
        self,
        conn: CallCaptureConnection,
        event: Dict[str, Any],
        *,
        rep_email: Optional[str],
        now: datetime,
    ) -> str:
        if not event_is_actionable(event, rep_email=rep_email):
            return "skipped"

        meet_url = extract_google_meet_url(event)
        if not meet_url:
            return "skipped"

        start_at = parse_event_datetime(event, "start")
        end_at = parse_event_datetime(event, "end")
        if not start_at:
            return "skipped"
        if end_at and end_at <= now:
            return "skipped"

        event_id = str(event.get("id") or "").strip()
        if not event_id:
            return "skipped"

        join_at = start_at - JOIN_LEAD_TIME
        if join_at < now - timedelta(minutes=2):
            return "skipped"

        existing = self.sessions.find_by_calendar_event(
            sales_rep_id=conn.profile_id,
            external_meeting_id=event_id,
        )
        if existing and existing.recall_bot_id:
            return "skipped"

        title = (event.get("summary") or "Google Meet").strip()
        session_id: UUID

        if existing:
            session_id = existing.id
        else:
            row = self.sessions.create_live_session(
                organization_id=conn.organization_id,
                sales_rep_id=conn.profile_id,
                channel="video",
                provider="google_meet",
                client_name=title[:255] if title else None,
                meeting_url=meet_url,
                external_meeting_id=event_id,
                started_at=start_at,
            )
            session_id = row.id

        result = await schedule_recall_for_session(
            session_id,
            meeting_url=meet_url,
            provider="google_meet",
            title=title,
            scheduled_start=join_at,
        )
        if result.get("status") == "scheduled" and result.get("bot_id"):
            logger.info(
                "calendar auto-scheduled bot session=%s event=%s join_at=%s",
                session_id,
                event_id,
                join_at.isoformat(),
            )
            return "scheduled"

        logger.warning(
            "calendar bot schedule failed session=%s event=%s result=%s",
            session_id,
            event_id,
            result,
        )
        return "skipped"

    @staticmethod
    def _rep_email(conn: CallCaptureConnection, credentials: ConnectorCredentials) -> Optional[str]:
        cfg = dict(conn.config or {})
        for key in ("google_email", "email", "profile_email"):
            val = cfg.get(key)
            if val:
                return str(val)
        extra = credentials.extra or {}
        for key in ("email", "google_email"):
            val = extra.get(key)
            if val:
                return str(val)
        return None

    async def _resolve_rep_email(
        self,
        conn: CallCaptureConnection,
        credentials: ConnectorCredentials,
    ) -> Optional[str]:
        email = self._rep_email(conn, credentials)
        if email:
            return email
        try:
            data = await google_get_json(
                credentials,
                GOOGLE_USERINFO_URL,
                provider="google_meet",
            )
        except Exception:
            logger.warning("could not fetch google userinfo profile=%s", conn.profile_id)
            return None
        email = (data.get("email") or "").strip()
        if not email:
            return None
        self.data.update_connection_config(
            organization_id=conn.organization_id,
            profile_id=conn.profile_id,
            provider="google_meet",
            config_patch={"google_email": email},
        )
        return email
