"""Inbox items on the existing notification feed. No second bus."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy.orm.attributes import flag_modified

from app.features.client_compat.notification_feed import INBOX_KEY
from app.services.notification_service import log_notification_event

logger = logging.getLogger(__name__)

_COPY = {
    "listing.status_changed": (
        "Listing status changed",
        "This listing is no longer cleared for a live open house. Practice history is still there.",
        ("push", "in_app"),
    ),
    "brief.marked_stale": (
        "Property brief is out of date",
        "The brief is marked stale. It is no longer presented as ready for a live open house.",
        ("in_app",),
    ),
    "open_house.upcoming_prep": (
        "Open house prep",
        "An open house is coming up. Check the listing status before you practice.",
        ("push",),
    ),
    "practice.weakest_skill_retry_available": (
        "A shorter retry is ready",
        "Your last open house practice scored one skill lowest. A retry scenario is ready.",
        ("in_app",),
    ),
}


def deliver(profile, event_type: str, *, action_url: str, attachment: str | None = None) -> None:
    if profile is None or event_type not in _COPY:
        return
    title, body, channels = _COPY[event_type]
    if event_type == "open_house.upcoming_prep" and attachment:
        body = f"{body} {attachment}"
    now = datetime.now(timezone.utc).isoformat()
    item = {
        "id": str(uuid4()),
        "type": event_type,
        "title": title,
        "body": body,
        "action_url": action_url,
        "action_label": "Open house",
        "created_at": now,
        "channel": "push" if "push" in channels else "in_app",
    }
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    inbox = dict(od.get(INBOX_KEY) or {}) if isinstance(od.get(INBOX_KEY), dict) else {}
    pushed = [entry for entry in list(inbox.get("pushed_items") or []) if isinstance(entry, dict)]
    pushed.append(item)
    inbox["pushed_items"] = pushed[-50:]
    profile.onboarding_data = {**od, INBOX_KEY: inbox}
    flag_modified(profile, "onboarding_data")
    if "push" in channels:
        log_notification_event("push", {"type": event_type, "user_id": str(profile.id), "action_url": action_url})
    logger.info("open house event=%s user=%s", event_type, profile.id)
