"""Publish Deal Feed events onto the existing notification inbox. No second bus."""

from __future__ import annotations

import logging
from datetime import date, datetime, timezone
from typing import Optional
from uuid import uuid4

from sqlalchemy.orm.attributes import flag_modified

from app.features.client_compat.notification_feed import INBOX_KEY
from app.services.notification_service import log_notification_event

from .algorithms import (
    REVENUE_CRITICAL_EVENTS,
    digest_bucket,
    digest_title,
    direct_body,
    direct_title,
    plan_delivery,
)

logger = logging.getLogger(__name__)


def _inbox(profile) -> tuple[dict, dict, list]:
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    inbox = dict(od.get(INBOX_KEY) or {}) if isinstance(od.get(INBOX_KEY), dict) else {}
    pushed = [item for item in list(inbox.get("pushed_items") or []) if isinstance(item, dict)]
    return od, inbox, pushed


def inbox_pressure(profile) -> tuple[int, bool]:
    """Pushes already sent today, and whether a revenue-critical item is still unread."""
    if profile is None:
        return 0, False
    _, inbox, pushed = _inbox(profile)
    read_ids = {str(item) for item in (inbox.get("read_ids") or [])}
    today = datetime.now(timezone.utc).date()
    pushes = 0
    revenue = False
    for item in pushed:
        created = _parse_day(item.get("created_at"))
        if item.get("channel") == "push" and created == today:
            pushes += 1
        if (
            item.get("type") in REVENUE_CRITICAL_EVENTS
            and str(item.get("id") or "") not in read_ids
        ):
            revenue = True
    return pushes, revenue


def _parse_day(value) -> Optional[date]:
    if not value:
        return None
    try:
        moment = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).date()


class FeedNotifier:
    def deliver(
        self,
        profile,
        event_type: str,
        *,
        actor_name: str,
        reason_label: str = "",
        action_url: str,
        action_label: str = "Open Flock",
    ) -> None:
        if profile is None:
            return
        pushes, revenue_pending = inbox_pressure(profile)
        plan = plan_delivery(
            event_type,
            pushes_today=pushes,
            revenue_critical_pending=revenue_pending,
        )
        now = datetime.now(timezone.utc)
        title = direct_title(event_type, actor_name, reason_label)
        if event_type in ("drop.published", "reply.on_your_drop"):
            title = digest_title(event_type, 1, actor_name)
        item = {
            "id": str(uuid4()),
            "type": event_type,
            "title": title,
            "body": direct_body(event_type) or None,
            "action_url": action_url,
            "action_label": action_label,
            "created_at": now.isoformat(),
            "channel": "push" if "push" in plan.channels else "in_app",
            "batch": plan.batch,
            "actor_name": actor_name,
            "count": 1,
            "bucket": digest_bucket(event_type, now),
        }
        self._store(profile, item)
        if "push" in plan.channels:
            log_notification_event("push", {"type": event_type, "user_id": str(profile.id)})
        if "email" in plan.channels:
            log_notification_event("email", {"type": event_type, "user_id": str(profile.id)})
        logger.info("deal feed event=%s user=%s deferred=%s", event_type, profile.id, plan.deferred)

    def _store(self, profile, item: dict) -> None:
        od, inbox, pushed = _inbox(profile)
        read_ids = {str(value) for value in (inbox.get("read_ids") or [])}
        bucket = item.get("bucket")
        if bucket:
            for existing in pushed:
                if (
                    existing.get("type") == item["type"]
                    and existing.get("bucket") == bucket
                    and str(existing.get("id") or "") not in read_ids
                ):
                    count = int(existing.get("count") or 1) + 1
                    existing["count"] = count
                    existing["title"] = digest_title(
                        item["type"],
                        count,
                        item.get("actor_name") or "A teammate",
                    )
                    existing["created_at"] = item["created_at"]
                    inbox["pushed_items"] = pushed[-50:]
                    profile.onboarding_data = {**od, INBOX_KEY: inbox}
                    flag_modified(profile, "onboarding_data")
                    return
        pushed.append(item)
        inbox["pushed_items"] = pushed[-50:]
        profile.onboarding_data = {**od, INBOX_KEY: inbox}
        flag_modified(profile, "onboarding_data")


FLOCK_ID_PREFIX = "flock:"


def _flock_uuid(raw_id: str):
    from uuid import UUID

    if not str(raw_id or "").startswith(FLOCK_ID_PREFIX):
        return None
    try:
        return UUID(str(raw_id)[len(FLOCK_ID_PREFIX) :])
    except ValueError:
        return None


def flock_inbox_items(db, user_id, limit: int = 50) -> list[dict]:
    """Rows from the notifications table, shaped like the bell's other items. Never cached."""
    from .algorithms import display_name, notification_link, notification_title
    from .repository import DealFeedRepository

    repo = DealFeedRepository(db)
    rows = repo.notifications_for(user_id, limit)
    actors = repo.profiles_by_ids(list({row.actor_id for row in rows}))
    items = []
    for row in rows:
        actor = actors.get(row.actor_id)
        name = display_name(actor.full_name if actor else None)
        created = row.created_at
        if created is not None and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        items.append(
            {
                "id": f"{FLOCK_ID_PREFIX}{row.id}",
                "type": f"flock.{row.notif_type}",
                "title": notification_title(row.notif_type, row.target_type, name),
                "body": None,
                "action_url": notification_link(row.target_type, row.post_id, row.actor_id),
                "action_label": "Open Flock",
                "is_read": bool(row.is_read),
                "created_at": (created or datetime.now(timezone.utc)).isoformat(),
            }
        )
    return items


def flock_mark_read(db, user_id, raw_id: str) -> bool:
    """True when the id belonged to the notifications table (and was handled here)."""
    from .repository import DealFeedRepository

    notif_id = _flock_uuid(raw_id)
    if notif_id is None:
        return False
    DealFeedRepository(db).mark_notification_read(user_id, notif_id)
    return True


def flock_dismiss(db, user_id, raw_id: str) -> bool:
    from .repository import DealFeedRepository

    notif_id = _flock_uuid(raw_id)
    if notif_id is None:
        return False
    DealFeedRepository(db).delete_notification(user_id, notif_id)
    return True


def flock_mark_all_read(db, user_id) -> None:
    from .repository import DealFeedRepository

    DealFeedRepository(db).mark_all_notifications_read(user_id)
