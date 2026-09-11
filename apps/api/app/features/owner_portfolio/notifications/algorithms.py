"""Pure owner-notification rules: cooldown, quiet hours, severity, trigger mapping."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.features.owner_portfolio.settings_admin.types import TriggerCategory

# Same store + trigger type will not fire again inside this window (flicker debounce).
COOLDOWN = timedelta(hours=24)

DEFAULT_OWNER_TIMEZONE = "America/New_York"

# In-app rollup + quiet-hours exemption.
HIGH_SEVERITY_MIN = 4

SEVERITY_BY_CATEGORY: dict[str, int] = {
    TriggerCategory.TURNOVER_RISK.value: 4,
    TriggerCategory.STORE_HEALTH_CHANGE.value: 4,
    TriggerCategory.MANAGER_DISENGAGEMENT.value: 4,
    TriggerCategory.PENDING_APPROVALS.value: 3,
    TriggerCategory.DNA_STALENESS.value: 2,
    TriggerCategory.WEEKLY_DIGEST.value: 1,
    TriggerCategory.BENCHMARK_UPDATE.value: 1,
}

_FREQUENCY_INTERVAL = {
    "immediate": COOLDOWN,
    "weekly": timedelta(days=7),
    "biweekly": timedelta(days=14),
    "daily": timedelta(days=1),
    "monthly": timedelta(days=30),
    "remind_after_3_days": timedelta(days=3),
}


def parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt
    except (TypeError, ValueError):
        return None


def resolve_owner_timezone(*candidates: Optional[str]) -> str:
    """Owner IANA zone only. Store location_region is a label, not a timezone."""
    for raw in candidates:
        name = (raw or "").strip()
        if not name:
            continue
        try:
            ZoneInfo(name)
            return name
        except (ZoneInfoNotFoundError, KeyError, ValueError):
            continue
    return DEFAULT_OWNER_TIMEZONE


def zoneinfo_for(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        return ZoneInfo(DEFAULT_OWNER_TIMEZONE)


def _parse_hhmm(raw: str, *, default_hour: int, default_minute: int = 0) -> tuple[int, int]:
    text = (raw or "").strip()
    try:
        parts = text.split(":")
        hour = int(parts[0])
        minute = int(parts[1]) if len(parts) > 1 else 0
        if 0 <= hour <= 23 and 0 <= minute <= 59:
            return hour, minute
    except (TypeError, ValueError):
        pass
    return default_hour, default_minute


def in_quiet_hours(
    now_utc: datetime,
    *,
    tz_name: str,
    start: str = "21:00",
    end: str = "07:00",
) -> bool:
    """Overnight windows wrap (e.g. 21:00–07:00). Compared in the owner timezone."""
    local = now_utc.astimezone(zoneinfo_for(tz_name))
    sh, sm = _parse_hhmm(start, default_hour=21)
    eh, em = _parse_hhmm(end, default_hour=7)
    start_m = sh * 60 + sm
    end_m = eh * 60 + em
    cur = local.hour * 60 + local.minute
    if start_m == end_m:
        return False
    if start_m < end_m:
        return start_m <= cur < end_m
    return cur >= start_m or cur < end_m


def master_muted(mute_until: Optional[str], now_utc: datetime) -> bool:
    until = parse_iso(mute_until)
    if until is None:
        return False
    return until > now_utc


def cooldown_key(store_id: str, category: str) -> str:
    return f"{store_id}|{category}"


def min_interval_for_frequency(frequency: Optional[str]) -> timedelta:
    key = (frequency or "immediate").strip().lower()
    return _FREQUENCY_INTERVAL.get(key, COOLDOWN)


def cooldown_elapsed(
    last_sent_iso: Optional[str],
    now_utc: datetime,
    *,
    frequency: Optional[str] = None,
) -> bool:
    last = parse_iso(last_sent_iso)
    if last is None:
        return True
    gap = min_interval_for_frequency(frequency)
    if gap < COOLDOWN:
        gap = COOLDOWN
    return now_utc - last >= gap


def trigger_from_alert_type(alert_type: str) -> Optional[str]:
    t = (alert_type or "").lower()
    if "turnover" in t:
        return TriggerCategory.TURNOVER_RISK.value
    if "manager" in t and "disengage" in t:
        return TriggerCategory.MANAGER_DISENGAGEMENT.value
    if "dna" in t or "stale" in t:
        return TriggerCategory.DNA_STALENESS.value
    if "health" in t:
        return TriggerCategory.STORE_HEALTH_CHANGE.value
    return None


def severity_for_category(category: str, *, health_band: Optional[str] = None) -> int:
    if category == TriggerCategory.STORE_HEALTH_CHANGE.value:
        if health_band == "red":
            return 5
        if health_band == "yellow":
            return 3
    return SEVERITY_BY_CATEGORY.get(category, 2)


def is_high_severity(category: str, *, health_band: Optional[str] = None) -> bool:
    return severity_for_category(category, health_band=health_band) >= HIGH_SEVERITY_MIN


def sort_events_worst_first(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    def key(ev: dict[str, Any]) -> tuple:
        sev = int(ev.get("severity") or 0)
        ts = parse_iso(ev.get("timestamp")) or datetime.min.replace(tzinfo=timezone.utc)
        return (-sev, -ts.timestamp(), str(ev.get("id") or ""))

    return sorted(events, key=key)


def should_deliver(
    *,
    trigger: dict[str, Any],
    now_utc: datetime,
    last_sent_iso: Optional[str],
    quiet: bool,
    muted: bool,
    high_severity: bool,
    exempt_high_severity: bool,
    channel: str,
) -> bool:
    if not trigger.get("enabled", True):
        return False
    channels = trigger.get("channels") if isinstance(trigger.get("channels"), dict) else {}
    if channel == "sms":
        return False
    if not channels.get(channel, channel == "in_app"):
        return False
    if muted:
        return False
    if not cooldown_elapsed(last_sent_iso, now_utc, frequency=trigger.get("frequency")):
        return False
    if quiet and not (high_severity and exempt_high_severity):
        return False
    return True


def digest_interval(digest_frequency: Optional[str]) -> timedelta:
    freq = (digest_frequency or "weekly").strip().lower()
    return _FREQUENCY_INTERVAL.get(freq, timedelta(days=7))


def weekly_digest_due(
    last_digest_iso: Optional[str], now_utc: datetime, digest_frequency: Optional[str]
) -> bool:
    last = parse_iso(last_digest_iso)
    if last is None:
        return True
    return now_utc - last >= digest_interval(digest_frequency)
