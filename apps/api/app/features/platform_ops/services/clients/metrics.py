from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.features.platform_ops.schemas.client import HealthStatus, LifecycleStatus


def _days_since(value: Optional[datetime]) -> Optional[int]:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - value).days


def extract_ops(settings: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    settings = settings or {}
    return {
        "internal_owner": settings.get("internal_owner"),
        "notes": settings.get("notes"),
        "tags": settings.get("tags") or [],
        "risk_flags": settings.get("risk_flags") or [],
        "renewal_date": settings.get("renewal_date"),
    }


def credentials_enabled(settings: Optional[Dict[str, Any]]) -> bool:
    if not settings:
        return True
    if settings.get("archived"):
        return False
    return settings.get("credentials_enabled", True) is not False


def invite_sent(settings: Optional[Dict[str, Any]]) -> bool:
    if not settings:
        return False
    return bool(settings.get("invite_sent_at"))


def compute_lifecycle(
    *,
    credentials_enabled: bool,
    invite_sent: bool,
    onboarding_completed: bool,
    last_activity_at: Optional[datetime],
) -> LifecycleStatus:
    if not credentials_enabled:
        return "suspended"
    if not invite_sent:
        return "prospect"
    if not onboarding_completed:
        return "onboarding"
    days = _days_since(last_activity_at)
    if days is not None and days > 30:
        return "at_risk"
    return "active"


def compute_health(
    *,
    credentials_enabled: bool,
    onboarding_completed: bool,
    last_activity_at: Optional[datetime],
    total_sessions: int,
) -> HealthStatus:
    if not credentials_enabled:
        return "suspended"
    days = _days_since(last_activity_at)
    if days is None:
        return "at_risk" if onboarding_completed else "unknown"
    if days > 30:
        return "at_risk"
    if days <= 7 and total_sessions > 0:
        return "healthy"
    if not onboarding_completed:
        return "moderate"
    return "moderate"
