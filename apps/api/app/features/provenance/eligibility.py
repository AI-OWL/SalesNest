"""How long a prior source check may be treated as current."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone


def verification_is_current(
    last_verified_at: datetime | None,
    now: datetime,
    interval: timedelta,
) -> bool:
    """True only inside the recheck window. A missing check is never current."""
    if last_verified_at is None:
        return False
    checked = last_verified_at
    if checked.tzinfo is None:
        checked = checked.replace(tzinfo=timezone.utc)
    moment = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    return moment - checked < interval
