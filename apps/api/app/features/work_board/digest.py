"""Compile and send the Work Board weekly digest email."""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.profiles import Profile
from app.models.work_board import WorkBoardDigestLog, WorkBoardItem
from app.services.email_service import send_work_board_weekly_digest_email

logger = logging.getLogger(__name__)


def _item_detail(item: WorkBoardItem) -> str:
    parts = [item.kind.replace("_", " ")]
    if item.due_date:
        parts.append(f"due {item.due_date.isoformat()}")
    if item.status == "in_progress":
        parts.append("in progress")
    return " · ".join(parts)


def _profiles_due_for_digest(db: Session) -> list[Profile]:
    cutoff = datetime.now(timezone.utc) - timedelta(days=settings.WORK_BOARD_DIGEST_DAYS)
    last_sent = {
        row.profile_id: row.sent_at
        for row in db.query(WorkBoardDigestLog)
        .order_by(WorkBoardDigestLog.sent_at.desc())
        .all()
    }
    assignees = {
        row[0]
        for row in db.query(WorkBoardItem.assignee_id)
        .filter(WorkBoardItem.assignee_id.isnot(None), WorkBoardItem.status != "done")
        .distinct()
        .all()
    }
    if not assignees:
        return []
    due: list[Profile] = []
    for profile in db.query(Profile).filter(Profile.id.in_(assignees)).all():
        sent_at = last_sent.get(profile.id)
        if sent_at is None or sent_at < cutoff:
            due.append(profile)
    return due


def send_due_digests(db: Session) -> int:
    """Send the weekly digest to every profile with open work that is due for one.

    Returns the number of digests sent (or logged, when email is unconfigured).
    """
    today = date.today()
    sent_count = 0
    for profile in _profiles_due_for_digest(db):
        open_items = (
            db.query(WorkBoardItem)
            .filter(WorkBoardItem.assignee_id == profile.id, WorkBoardItem.status != "done")
            .order_by(WorkBoardItem.due_date.asc().nullslast(), WorkBoardItem.created_at.desc())
            .limit(20)
            .all()
        )
        if not open_items:
            continue
        pairs = [(item.title, _item_detail(item)) for item in open_items]
        error = send_work_board_weekly_digest_email(
            to_email=profile.email or "",
            recipient_name=profile.full_name or "",
            items=pairs,
        )
        if error:
            logger.warning("Work Board digest failed for profile=%s: %s", profile.id, error)
            continue
        db.add(WorkBoardDigestLog(profile_id=profile.id))
        sent_count += 1
    db.commit()
    logger.info("Work Board digest run complete: %d sent, as of %s", sent_count, today.isoformat())
    return sent_count
