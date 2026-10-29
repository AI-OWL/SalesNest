"""Push Work Board events into a profile's existing notification inbox.

Reuses the same `onboarding_data.notification_inbox.pushed_items` mechanism as
`app/features/workspace/notifications.py` — there is no separate notifications
table for the product inbox, so Work Board events are appended the same way.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.features.client_compat import notification_feed as nf


def _append_inbox_item(profile: Any, item: Dict[str, Any]) -> None:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed: List[Dict[str, Any]] = list(inbox.get("pushed_items") or [])
    item_id = item.get("id")
    pushed = [p for p in pushed if p.get("id") != item_id]
    pushed.append(item)
    inbox = {**inbox, "pushed_items": pushed[-50:]}
    profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}


def push_work_board_notification(
    profile: Any,
    *,
    notif_type: str,
    title: str,
    body: str,
    action_url: Optional[str] = None,
    action_label: Optional[str] = None,
) -> None:
    """Append a Work Board event to `profile`'s inbox. Caller commits the session."""
    _append_inbox_item(
        profile,
        {
            "id": f"work_board:{uuid.uuid4()}",
            "type": notif_type,
            "title": title,
            "body": body,
            "action_url": action_url,
            "action_label": action_label,
            "created_at": datetime.now(timezone.utc).isoformat(),
        },
    )
