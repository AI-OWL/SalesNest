"""A manager's one-click practice reminder, delivered to the rep's inbox."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.client_compat.notification_feed import INBOX_KEY
from app.features.team.org_rep_roster import org_sales_rep_clause
from app.features.work_board.notifications import push_work_board_notification
from app.models.profiles import Profile

NUDGE_COOLDOWN = timedelta(hours=24)
NUDGE_KEY = "team_nudge_last_sent"


def recent_nudge(raw: Any, now: datetime) -> Optional[datetime]:
    """When the rep was nudged, if that was inside the cooldown."""
    try:
        at = datetime.fromisoformat(str(raw))
    except ValueError:
        return None
    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    return at if now - at < NUDGE_COOLDOWN else None


def nudge_rep(db: Session, org_id: UUID, rep_id: UUID, sender: str) -> tuple[bool, datetime]:
    """Returns (sent, nudged_at). Caller commits."""
    rep = (
        db.query(Profile)
        .filter(Profile.id == rep_id, org_sales_rep_clause(org_id))
        .with_for_update()
        .first()
    )
    if rep is None:
        raise LookupError("Rep not found")
    now = datetime.now(timezone.utc)
    od = rep.onboarding_data if isinstance(rep.onboarding_data, dict) else {}
    inbox = od.get(INBOX_KEY) if isinstance(od.get(INBOX_KEY), dict) else {}
    last = recent_nudge(inbox.get(NUDGE_KEY), now)
    if last:
        return False, last
    push_work_board_notification(
        rep,
        notif_type="manager_feedback",  # rep inboxes only show known types
        title=f"{sender or 'Your manager'} nudged you to practice",
        body="Take a few minutes today to keep your training moving.",
        action_url="/training",
        action_label="Start practice",
    )
    od = rep.onboarding_data
    rep.onboarding_data = {**od, INBOX_KEY: {**od[INBOX_KEY], NUDGE_KEY: now.isoformat()}}
    return True, now
