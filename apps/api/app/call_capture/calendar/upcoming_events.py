"""Fetch and normalize upcoming Google Calendar events for the rep UI."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy import text

from app.call_capture.bot.google_meet_links import extract_google_meet_url, parse_event_datetime
from app.call_capture.connectors.env import CallCaptureConnectorEnv
from app.call_capture.connectors.registry import get_call_capture_connector
from app.config import settings
from app.database import get_db_session
from app.features.call_capture.data import CallCaptureData
from app.features.crm.encryption import decrypt_credentials
from app.features.workspace.data import WorkspaceData
from app.models import WorkspaceUserConnection
from app.workspace.connectors.google.oauth import google_get_json
from app.workspace.contracts import ConnectorCredentials

logger = logging.getLogger(__name__)

CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
DEFAULT_LOOKAHEAD_DAYS = 7
MAX_LOOKAHEAD_DAYS = 14


def _start_of_utc_day(dt: datetime) -> datetime:
    dt = dt.astimezone(timezone.utc)
    return dt.replace(hour=0, minute=0, second=0, microsecond=0)


def _normalize_event(event: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    start = parse_event_datetime(event, "start")
    if not start:
        return None
    end = parse_event_datetime(event, "end") or start
    status = str(event.get("status") or "confirmed").lower()
    meet_url = extract_google_meet_url(event)
    organizer = (event.get("organizer") or {}).get("email")
    return {
        "event_id": str(event.get("id") or ""),
        "title": (event.get("summary") or "Untitled meeting").strip(),
        "start_at": start.isoformat(),
        "end_at": end.isoformat(),
        "status": status,
        "meet_url": meet_url,
        "html_link": event.get("htmlLink"),
        "organizer_email": organizer,
        "location": (event.get("location") or "").strip() or None,
        "has_conflict": False,
        "conflicting_event_ids": [],
    }


def _ranges_overlap(a_start: datetime, a_end: datetime, b_start: datetime, b_end: datetime) -> bool:
    return a_start < b_end and b_start < a_end


def _mark_conflicts(meetings: List[Dict[str, Any]]) -> None:
    parsed: List[Tuple[int, datetime, datetime, str]] = []
    for idx, m in enumerate(meetings):
        if m.get("status") == "cancelled":
            continue
        try:
            start = datetime.fromisoformat(str(m["start_at"]).replace("Z", "+00:00"))
            end = datetime.fromisoformat(str(m["end_at"]).replace("Z", "+00:00"))
        except (ValueError, KeyError):
            continue
        if start.tzinfo is None:
            start = start.replace(tzinfo=timezone.utc)
        if end.tzinfo is None:
            end = end.replace(tzinfo=timezone.utc)
        parsed.append((idx, start, end, str(m.get("event_id") or "")))

    for i, (idx_a, start_a, end_a, _id_a) in enumerate(parsed):
        conflicts: List[str] = []
        for j, (_, start_b, end_b, id_b) in enumerate(parsed):
            if i == j or not id_b:
                continue
            if _ranges_overlap(start_a, end_a, start_b, end_b):
                conflicts.append(id_b)
        if conflicts:
            meetings[idx_a]["has_conflict"] = True
            meetings[idx_a]["conflicting_event_ids"] = conflicts


async def fetch_calendar_events(
    credentials: ConnectorCredentials,
    *,
    time_min: datetime,
    time_max: datetime,
) -> List[Dict[str, Any]]:
    params = {
        "singleEvents": True,
        "orderBy": "startTime",
        "timeMin": time_min.astimezone(timezone.utc).isoformat(),
        "timeMax": time_max.astimezone(timezone.utc).isoformat(),
        "maxResults": 100,
        "showDeleted": False,
    }
    data = await google_get_json(
        credentials,
        CALENDAR_EVENTS_URL,
        params=params,
        provider="google_calendar",
    )
    meetings: List[Dict[str, Any]] = []
    for event in data.get("items") or []:
        normalized = _normalize_event(event)
        if normalized and normalized.get("event_id"):
            meetings.append(normalized)
    _mark_conflicts(meetings)
    meetings.sort(key=lambda m: m.get("start_at") or "")
    return meetings


async def _refresh_credentials_if_needed(
    credentials: ConnectorCredentials,
    *,
    provider: str,
    organization_id: UUID,
    profile_id: UUID,
) -> ConnectorCredentials:
    if provider != "google_meet":
        return credentials
    connector = get_call_capture_connector("google_meet", CallCaptureConnectorEnv.from_settings())
    if not connector:
        return credentials
    buffer = timedelta(seconds=int(settings.WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS))
    expires = credentials.expires_at
    if expires and expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires and expires <= datetime.now(timezone.utc) + buffer:
        refreshed = await connector.refresh_credentials(credentials)
        CallCaptureData().update_connection_credentials(
            organization_id=organization_id,
            profile_id=profile_id,
            provider="google_meet",
            credentials=refreshed,
        )
        return refreshed
    return credentials


def _load_call_capture_google_meet(
    organization_id: UUID, profile_id: UUID
) -> Optional[Tuple[ConnectorCredentials, str]]:
    creds = CallCaptureData().load_connection_credentials(
        organization_id=organization_id,
        profile_id=profile_id,
        provider="google_meet",
    )
    if not creds:
        return None
    return creds, "google_meet"


def _load_workspace_google_calendar(
    organization_id: UUID, profile_id: UUID
) -> Optional[Tuple[ConnectorCredentials, str]]:
    with get_db_session() as db:
        row = (
            db.query(WorkspaceUserConnection)
            .filter(
                WorkspaceUserConnection.profile_id == profile_id,
                WorkspaceUserConnection.organization_id == organization_id,
                WorkspaceUserConnection.provider == "google_calendar",
                WorkspaceUserConnection.status == "connected",
            )
            .first()
        )
        if not row or not row.credentials_encrypted:
            return None
        raw = decrypt_credentials(row.credentials_encrypted)
        if not raw:
            return None
        return ConnectorCredentials.model_validate(raw), "google_calendar"


def _load_org_workspace_google_calendar(
    organization_id: UUID,
) -> Optional[Tuple[ConnectorCredentials, str]]:
    row = WorkspaceData().get_connection_row(organization_id, "google_calendar")
    if not row or row.status != "connected" or not row.credentials_encrypted:
        return None
    raw = decrypt_credentials(row.credentials_encrypted)
    if not raw:
        return None
    return ConnectorCredentials.model_validate(raw), "google_calendar"


_UNAVAILABLE = "Couldn't reach Google Calendar. Reconnect it in Integrations if this continues."


def _synced_meetings(
    organization_id: UUID, days: int, time_min: datetime, time_max: datetime
) -> Optional[Dict[str, Any]]:
    """Last synced meetings of the workspace calendar, for when Google can't be read live."""
    row = WorkspaceData().get_connection_row(organization_id, "google_calendar")
    if not row or row.status != "connected":
        return None
    with get_db_session() as db:
        rows = db.execute(
            text(
                """SELECT DISTINCT ON (external_id) external_id, snippet, occurred_at, payload
                   FROM workspace_ingest_events
                   WHERE organization_id = :org AND connection_id = :c
                     AND event_type = 'calendar.event' AND external_id IS NOT NULL
                     AND occurred_at BETWEEN :since AND :until
                   ORDER BY external_id, created_at DESC"""
            ),
            {"org": organization_id, "c": row.id, "since": time_min, "until": time_max},
        ).all()
    meetings: List[Dict[str, Any]] = []
    for event_id, title, at, payload in rows:
        p = payload if isinstance(payload, dict) else {}
        if p.get("status") == "cancelled":
            continue
        start = (at if at.tzinfo else at.replace(tzinfo=timezone.utc)).isoformat()
        meetings.append(
            {
                "event_id": event_id,
                "title": (title or "").strip() or "Untitled meeting",
                "start_at": start,
                "end_at": start,
                "status": "confirmed",
                "html_link": p.get("html_link"),
            }
        )
    meetings.sort(key=lambda m: m["start_at"])
    synced = row.last_sync_at or datetime.now(timezone.utc)
    return {
        "connected": True,
        "source": "google_calendar",
        "days": days,
        "synced_at": synced.isoformat(),
        "meetings": meetings[:100],
        "message": _UNAVAILABLE,
    }


async def list_upcoming_meetings(
    *,
    organization_id: UUID,
    profile_id: UUID,
    days: int = DEFAULT_LOOKAHEAD_DAYS,
) -> Dict[str, Any]:
    days = max(1, min(int(days), MAX_LOOKAHEAD_DAYS))
    now = datetime.now(timezone.utc)
    time_min = _start_of_utc_day(now)
    time_max = time_min + timedelta(days=days)

    resolved = _load_call_capture_google_meet(organization_id, profile_id)
    if not resolved:
        resolved = _load_workspace_google_calendar(organization_id, profile_id)
    if not resolved:
        resolved = _load_org_workspace_google_calendar(organization_id)
    if not resolved:
        synced = _synced_meetings(organization_id, days, time_min, time_max)
        if synced:
            return synced
        return {
            "connected": False,
            "source": None,
            "days": days,
            "synced_at": now.isoformat(),
            "meetings": [],
            "message": "Connect Google Meet (Call capture) or Google Calendar (Workspace) to see upcoming meetings.",
        }

    credentials, source = resolved
    try:
        credentials = await _refresh_credentials_if_needed(
            credentials,
            provider=source,
            organization_id=organization_id,
            profile_id=profile_id,
        )
        meetings = await fetch_calendar_events(
            credentials,
            time_min=time_min,
            time_max=time_max,
        )
        return {
            "connected": True,
            "source": source,
            "days": days,
            "synced_at": now.isoformat(),
            "meetings": meetings,
            "message": None,
        }
    except Exception as exc:
        logger.exception(
            "upcoming calendar fetch failed org=%s profile=%s source=%s",
            organization_id,
            profile_id,
            source,
        )
        synced = _synced_meetings(organization_id, days, time_min, time_max)
        if synced and synced["meetings"]:
            return synced
        return {
            "connected": True,
            "source": source,
            "days": days,
            "synced_at": now.isoformat(),
            "meetings": [],
            "message": str(exc)[:500],
        }
