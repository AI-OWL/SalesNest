"""Inbox items on the existing notification feed. No second bus."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy.orm.attributes import flag_modified

from app.features.client_compat.notification_feed import INBOX_KEY
from app.services.notification_service import log_notification_event

logger = logging.getLogger(__name__)

_BATCH_WINDOW = timedelta(hours=2)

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
    "assignment.created": (
        "New practice assignment",
        "Your manager assigned a practice desk session. Open it to review the facts and practice.",
        ("push", "in_app"),
    ),
    "assignment.completed": (
        "Assigned practice completed",
        "A rep finished an assigned practice session.",
        ("in_app",),
    ),
    "assignment.overdue": (
        "Assigned practice is overdue",
        "An assignment passed its due date and some reps have not finished.",
        ("in_app",),
    ),
}

# Events that collapse into one unread inbox row per action_url inside the batch window.
_BATCHED = frozenset({"assignment.completed"})


def deliver(
    profile,
    event_type: str,
    *,
    action_url: str,
    attachment: str | None = None,
    body: str | None = None,
    action_label: str = "Open house",
) -> None:
    if profile is None or event_type not in _COPY:
        return
    title, default_body, channels = _COPY[event_type]
    text = body or default_body
    if event_type == "open_house.upcoming_prep" and attachment:
        text = f"{text} {attachment}"
    now = datetime.now(timezone.utc)
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    inbox = dict(od.get(INBOX_KEY) or {}) if isinstance(od.get(INBOX_KEY), dict) else {}
    pushed = [entry for entry in list(inbox.get("pushed_items") or []) if isinstance(entry, dict)]
    read_ids = {str(item) for item in (inbox.get("read_ids") or [])}
    merged = event_type in _BATCHED and _merge_into_unread(
        pushed, read_ids, event_type, action_url, text, now
    )
    if not merged:
        pushed.append(
            {
                "id": str(uuid4()),
                "type": event_type,
                "title": title,
                "body": text,
                "action_url": action_url,
                "action_label": action_label,
                "created_at": now.isoformat(),
                "channel": "push" if "push" in channels else "in_app",
            }
        )
    inbox["pushed_items"] = pushed[-50:]
    profile.onboarding_data = {**od, INBOX_KEY: inbox}
    flag_modified(profile, "onboarding_data")
    if "push" in channels:
        log_notification_event(
            "push", {"type": event_type, "user_id": str(profile.id), "action_url": action_url}
        )
    logger.info("open house event=%s user=%s batched=%s", event_type, profile.id, merged)


def _merge_into_unread(
    pushed: list[dict],
    read_ids: set[str],
    event_type: str,
    action_url: str,
    text: str,
    now: datetime,
) -> bool:
    for item in reversed(pushed):
        if item.get("type") != event_type or item.get("action_url") != action_url:
            continue
        if str(item.get("id")) in read_ids:
            return False
        try:
            created = datetime.fromisoformat(str(item.get("created_at")))
        except ValueError:
            return False
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if now - created > _BATCH_WINDOW:
            return False
        lines = [line for line in str(item.get("body") or "").split("\n") if line.strip()]
        if text not in lines:
            lines.append(text)
        item["body"] = "\n".join(lines[-8:])
        item["batched_count"] = int(item.get("batched_count") or 1) + 1
        item["created_at"] = now.isoformat()
        return True
    return False
