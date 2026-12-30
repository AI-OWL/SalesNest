"""Resolve organization IANA timezone for analytics day bucketing."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.features.owner_portfolio.notifications.algorithms import (
    DEFAULT_OWNER_TIMEZONE,
    resolve_owner_timezone,
)

DEFAULT_ORG_TIMEZONE = DEFAULT_OWNER_TIMEZONE


def validate_iana_timezone(name: str) -> str:
    cleaned = (name or "").strip()
    if not cleaned:
        raise ValueError("timezone is required")
    try:
        ZoneInfo(cleaned)
    except (ZoneInfoNotFoundError, KeyError, ValueError) as exc:
        raise ValueError(f"Invalid IANA timezone: {cleaned}") from exc
    return cleaned


def org_timezone_name(org: Any, default: str = DEFAULT_ORG_TIMEZONE) -> str:
    """Prefer organizations.timezone column; fall back to settings JSON; then default."""
    col = getattr(org, "timezone", None)
    settings = getattr(org, "settings", None) or {}
    nested = None
    if isinstance(settings, dict):
        nested = (
            ((settings.get("settings_admin") or {}).get("notifications") or {})
            .get("global", {})
            .get("timezone")
        )
        if not nested:
            nested = settings.get("timezone")
    return resolve_owner_timezone(col, nested, default)


def zone_for_org(org: Any) -> ZoneInfo:
    name = org_timezone_name(org)
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        return ZoneInfo(DEFAULT_ORG_TIMEZONE)


def local_day(dt: datetime, org: Any) -> date:
    """Calendar day of `dt` in the organization's timezone. `dt` stored/assumed UTC."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(zone_for_org(org)).date()


def resolve_hire_date(
    *,
    profile_hire_date: Optional[date],
    enrollment_enrolled_at: Optional[datetime],
    profile_created_at: Optional[datetime],
) -> Optional[date]:
    """Prefer profiles.hire_date; else enrollment; else created_at (migration backfill target)."""
    if profile_hire_date is not None:
        return profile_hire_date
    if enrollment_enrolled_at is not None:
        if enrollment_enrolled_at.tzinfo is None:
            enrollment_enrolled_at = enrollment_enrolled_at.replace(tzinfo=timezone.utc)
        return enrollment_enrolled_at.astimezone(timezone.utc).date()
    if profile_created_at is not None:
        if profile_created_at.tzinfo is None:
            profile_created_at = profile_created_at.replace(tzinfo=timezone.utc)
        return profile_created_at.astimezone(timezone.utc).date()
    return None
