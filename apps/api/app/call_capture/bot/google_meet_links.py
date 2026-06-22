"""Parse Google Calendar events for Meet join URLs and timing."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, Optional

MEET_URL_RE = re.compile(
    r"https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}(?:\?[^\s]*)?",
    re.IGNORECASE,
)


def extract_google_meet_url(event: Dict[str, Any]) -> Optional[str]:
    """Return a Meet join URL from a Calendar API event, if present."""
    hangout = (event.get("hangoutLink") or "").strip()
    if hangout and "meet.google.com" in hangout.lower():
        return hangout

    conference = event.get("conferenceData") or {}
    for entry in conference.get("entryPoints") or []:
        if str(entry.get("entryPointType") or "").lower() == "video":
            uri = (entry.get("uri") or "").strip()
            if uri and "meet.google.com" in uri.lower():
                return uri

    for field in ("location", "description"):
        text = event.get(field) or ""
        match = MEET_URL_RE.search(str(text))
        if match:
            return match.group(0)

    return None


def parse_event_datetime(event: Dict[str, Any], key: str) -> Optional[datetime]:
    block = event.get(key) or {}
    raw = block.get("dateTime")
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def event_is_actionable(event: Dict[str, Any], *, rep_email: Optional[str] = None) -> bool:
    if str(event.get("status") or "").lower() == "cancelled":
        return False
    if not parse_event_datetime(event, "start"):
        return False
    if not extract_google_meet_url(event):
        return False
    if not rep_email:
        return True

    email = rep_email.strip().lower()
    organizer = ((event.get("organizer") or {}).get("email") or "").strip().lower()
    if organizer == email:
        return True

    attendees = event.get("attendees") or []
    if not attendees:
        return True

    for attendee in attendees:
        if (attendee.get("email") or "").strip().lower() != email:
            continue
        status = str(attendee.get("responseStatus") or "needsAction").lower()
        return status in ("accepted", "tentative", "needsaction", "needs_action")
    return False
