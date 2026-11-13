"""Transactional app_notifications helpers (deduped inserts)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Iterable, Optional
from uuid import UUID

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.teams import AppNotification

from .constants import (
    NOTIF_ASSIGNMENT_CREATED,
    NOTIF_ASSIGNMENT_DUE_24H,
    NOTIF_ASSIGNMENT_OVERDUE,
    NOTIF_TEAM_ADDED,
    NOTIF_TEAM_ARCHIVED,
    NOTIF_TEAM_MEMBER_JOINED,
    NOTIF_TEAM_MEMBER_LEFT,
    NOTIF_TEAM_REMOVED,
    NOTIF_TEAM_UPDATED,
)

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def insert_notification(
    db: Session,
    *,
    user_id: UUID,
    ntype: str,
    title: str,
    body: Optional[str],
    dedupe_key: str,
    deep_link: Optional[str] = None,
    payload: Optional[dict[str, Any]] = None,
) -> bool:
    """Insert one notification. Returns True if inserted, False if deduped."""
    stmt = (
        pg_insert(AppNotification)
        .values(
            user_id=user_id,
            type=ntype,
            title=title[:256],
            body=(body or None) and body[:1000],
            payload=payload or {},
            deep_link=deep_link,
            channel="in_app",
            created_at=_now(),
            dedupe_key=dedupe_key[:256],
        )
        .on_conflict_do_nothing(index_elements=["dedupe_key"])
    )
    result = db.execute(stmt)
    return bool(result.rowcount)


def _insert_quietly(db: Session, **kwargs: Any) -> bool:
    """Insert one row. Dedupe is a no-op; any other failure is logged and swallowed."""
    try:
        with db.begin_nested():
            return insert_notification(db, **kwargs)
    except Exception:
        logger.warning(
            "team notification insert failed type=%s",
            kwargs.get("ntype"),
            exc_info=True,
        )
        return False


def person_label(full_name: Optional[str]) -> str:
    cleaned = " ".join((full_name or "").split())
    return cleaned or "A teammate"


def fanout_recipients(
    user_ids: Iterable[UUID], exclude_ids: Optional[Iterable[UUID]] = None
) -> list[UUID]:
    skip = set(exclude_ids or ())
    out: list[UUID] = []
    seen: set[UUID] = set()
    for uid in user_ids:
        if uid in skip or uid in seen:
            continue
        seen.add(uid)
        out.append(uid)
    return out


def member_joined_dedupe_key(event_id: UUID, membership_id: UUID, user_id: UUID) -> str:
    return f"team_member_joined:{event_id}:{membership_id}:{user_id}"[:256]


def member_left_dedupe_key(event_id: UUID, membership_id: UUID, user_id: UUID) -> str:
    return f"team_member_left:{event_id}:{membership_id}:{user_id}"[:256]


def team_updated_dedupe_key(event_id: UUID, version: int, user_id: UUID) -> str:
    return f"team_updated:{event_id}:{version}:{user_id}"[:256]


def member_joined_copy(member_name: str, team_name: str) -> tuple[str, str]:
    return ("Teammate joined", f"{person_label(member_name)} joined {team_name}")


def member_left_copy(member_name: str, team_name: str) -> tuple[str, str]:
    return ("Teammate left", f"{person_label(member_name)} left {team_name}")


def team_updated_copy(
    team_name: str, *, name_changed: bool, description_changed: bool
) -> tuple[str, str]:
    if name_changed and description_changed:
        detail = "The name and details were updated."
    elif name_changed:
        detail = "The name changed."
    else:
        detail = "Details were updated."
    return ("Team updated", f"{team_name} was updated. {detail}")


def _fan_out(
    db: Session,
    *,
    user_ids: Iterable[UUID],
    exclude_ids: Optional[Iterable[UUID]],
    ntype: str,
    title: str,
    body: str,
    dedupe_key_for,
    deep_link: str,
    payload: dict[str, Any],
) -> int:
    sent = 0
    for uid in fanout_recipients(user_ids, exclude_ids):
        if _insert_quietly(
            db,
            user_id=uid,
            ntype=ntype,
            title=title,
            body=body,
            dedupe_key=dedupe_key_for(uid),
            deep_link=deep_link,
            payload=payload,
        ):
            sent += 1
    return sent


def notify_team_member_joined(
    db: Session,
    *,
    recipient_ids: Iterable[UUID],
    team_id: UUID,
    team_name: str,
    member_name: str,
    membership_id: UUID,
    event_id: UUID,
    exclude_ids: Optional[Iterable[UUID]] = None,
) -> int:
    """Tell other members someone joined. Skips the new member and the actor."""
    title, body = member_joined_copy(member_name, team_name)
    return _fan_out(
        db,
        user_ids=recipient_ids,
        exclude_ids=exclude_ids,
        ntype=NOTIF_TEAM_MEMBER_JOINED,
        title=title,
        body=body,
        dedupe_key_for=lambda uid: member_joined_dedupe_key(event_id, membership_id, uid),
        deep_link=f"/teams/{team_id}",
        payload={
            "team_id": str(team_id),
            "membership_id": str(membership_id),
            "event_id": str(event_id),
        },
    )


def notify_team_member_left(
    db: Session,
    *,
    recipient_ids: Iterable[UUID],
    team_id: UUID,
    team_name: str,
    member_name: str,
    membership_id: UUID,
    event_id: UUID,
    exclude_ids: Optional[Iterable[UUID]] = None,
) -> int:
    """Tell remaining members someone left. Skips the removed user and the actor."""
    title, body = member_left_copy(member_name, team_name)
    return _fan_out(
        db,
        user_ids=recipient_ids,
        exclude_ids=exclude_ids,
        ntype=NOTIF_TEAM_MEMBER_LEFT,
        title=title,
        body=body,
        dedupe_key_for=lambda uid: member_left_dedupe_key(event_id, membership_id, uid),
        deep_link=f"/teams/{team_id}",
        payload={
            "team_id": str(team_id),
            "membership_id": str(membership_id),
            "event_id": str(event_id),
        },
    )


def notify_team_updated(
    db: Session,
    *,
    recipient_ids: Iterable[UUID],
    team_id: UUID,
    team_name: str,
    version: int,
    event_id: UUID,
    name_changed: bool,
    description_changed: bool,
    exclude_ids: Optional[Iterable[UUID]] = None,
) -> int:
    title, body = team_updated_copy(
        team_name, name_changed=name_changed, description_changed=description_changed
    )
    return _fan_out(
        db,
        user_ids=recipient_ids,
        exclude_ids=exclude_ids,
        ntype=NOTIF_TEAM_UPDATED,
        title=title,
        body=body,
        dedupe_key_for=lambda uid: team_updated_dedupe_key(event_id, version, uid),
        deep_link=f"/teams/{team_id}",
        payload={
            "team_id": str(team_id),
            "event_id": str(event_id),
            "version": version,
            "name_changed": name_changed,
            "description_changed": description_changed,
        },
    )


def notify_team_added(
    db: Session,
    *,
    user_id: UUID,
    team_id: UUID,
    team_name: str,
    membership_id: UUID,
    assignment_count: int,
) -> None:
    body = f"You've been added to {team_name}."
    if assignment_count:
        body = f"You've been added to {team_name} with {assignment_count} assignment(s)."
    _insert_quietly(
        db,
        user_id=user_id,
        ntype=NOTIF_TEAM_ADDED,
        title="Added to a team",
        body=body,
        dedupe_key=f"team_added:{team_id}:{user_id}:{membership_id}",
        deep_link=f"/teams/{team_id}",
        payload={"team_id": str(team_id), "assignment_count": assignment_count},
    )


def notify_team_removed(
    db: Session, *, user_id: UUID, team_id: UUID, team_name: str, membership_id: UUID
) -> None:
    _insert_quietly(
        db,
        user_id=user_id,
        ntype=NOTIF_TEAM_REMOVED,
        title="Removed from a team",
        body=f"You're no longer a member of {team_name}.",
        dedupe_key=f"team_removed:{team_id}:{user_id}:{membership_id}",
        deep_link="/teams",
        payload={"team_id": str(team_id)},
    )


def notify_assignment_created(
    db: Session,
    *,
    user_id: UUID,
    team_id: UUID,
    assignment_id: UUID,
    title: str,
) -> None:
    insert_notification(
        db,
        user_id=user_id,
        ntype=NOTIF_ASSIGNMENT_CREATED,
        title="New team assignment",
        body=title,
        dedupe_key=f"assignment_created:{assignment_id}:{user_id}",
        deep_link=f"/teams/{team_id}",
        payload={"team_id": str(team_id), "assignment_id": str(assignment_id)},
    )


def notify_team_archived(db: Session, *, user_id: UUID, team_id: UUID, team_name: str) -> None:
    insert_notification(
        db,
        user_id=user_id,
        ntype=NOTIF_TEAM_ARCHIVED,
        title="Team archived",
        body=f"{team_name} was archived. Assignments and reminders have stopped.",
        dedupe_key=f"team_archived:{team_id}:{user_id}",
        deep_link="/teams",
        payload={"team_id": str(team_id)},
    )


def notify_assignment_due(
    db: Session,
    *,
    user_id: UUID,
    team_id: UUID,
    assignment_id: UUID,
    title: str,
    overdue: bool,
) -> bool:
    ntype = NOTIF_ASSIGNMENT_OVERDUE if overdue else NOTIF_ASSIGNMENT_DUE_24H
    prefix = "assignment_overdue" if overdue else "assignment_due_24h"
    return insert_notification(
        db,
        user_id=user_id,
        ntype=ntype,
        title="Assignment overdue" if overdue else "Assignment due soon",
        body=title,
        dedupe_key=f"{prefix}:{assignment_id}:{user_id}",
        deep_link=f"/teams/{team_id}",
        payload={"team_id": str(team_id), "assignment_id": str(assignment_id)},
    )


def list_for_user(db: Session, user_id: UUID, *, limit: int = 20) -> list[AppNotification]:
    return (
        db.query(AppNotification)
        .filter(AppNotification.user_id == user_id)
        .order_by(AppNotification.created_at.desc())
        .limit(limit)
        .all()
    )


def unread_count(db: Session, user_id: UUID) -> int:
    return (
        db.query(AppNotification)
        .filter(AppNotification.user_id == user_id, AppNotification.read_at.is_(None))
        .count()
    )


def mark_read(db: Session, user_id: UUID, notification_id: UUID) -> bool:
    row = (
        db.query(AppNotification)
        .filter(AppNotification.id == notification_id, AppNotification.user_id == user_id)
        .one_or_none()
    )
    if not row:
        return False
    if row.read_at is None:
        row.read_at = _now()
    return True


def mark_all_read(db: Session, user_id: UUID) -> int:
    rows = (
        db.query(AppNotification)
        .filter(AppNotification.user_id == user_id, AppNotification.read_at.is_(None))
        .all()
    )
    now = _now()
    for row in rows:
        row.read_at = now
    return len(rows)


def to_inbox_dicts(rows: list[AppNotification]) -> list[dict[str, Any]]:
    """Shape compatible with client_compat notification feed items."""
    out: list[dict[str, Any]] = []
    for row in rows:
        created = row.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        out.append(
            {
                "id": str(row.id),
                "type": row.type,
                "title": row.title,
                "body": row.body,
                "action_url": row.deep_link,
                "action_label": "View team",
                "is_read": row.read_at is not None,
                "created_at": created.isoformat() if created else None,
                "source": "app_notifications",
            }
        )
    return out
