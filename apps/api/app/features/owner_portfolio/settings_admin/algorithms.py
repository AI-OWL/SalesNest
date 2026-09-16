"""Pure algorithms for Settings & Admin (sortable/filterable, no DB)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Optional

from .types import (
    INACTIVE_DAYS_THRESHOLD,
    ROLE_DISPLAY,
    ROLE_INVITE_ALIAS,
    ROLE_PERMISSION_SUMMARY,
    UserRole,
    UserStatus,
)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        raw = value.replace("Z", "+00:00") if value.endswith("Z") else value
        dt = datetime.fromisoformat(raw)
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt
    except (TypeError, ValueError):
        return None


def normalize_role(raw: Optional[str]) -> str:
    key = (raw or "").strip().lower()
    if key in {"manager", "admin"}:
        return UserRole.ADMIN.value
    if key in ROLE_INVITE_ALIAS:
        return ROLE_INVITE_ALIAS[key]
    if key in {UserRole.OWNER.value, UserRole.ADMIN.value, UserRole.SALESREP.value}:
        return key
    return UserRole.SALESREP.value


def role_display_label(role: str) -> str:
    return ROLE_DISPLAY.get(normalize_role(role), role.title())


def permission_summary(role: str) -> dict[str, list[str]]:
    normalized = normalize_role(role)
    return dict(
        ROLE_PERMISSION_SUMMARY.get(normalized) or ROLE_PERMISSION_SUMMARY[UserRole.SALESREP.value]
    )


def is_inactive(
    last_login_at: Optional[datetime],
    *,
    status: str,
    now: Optional[datetime] = None,
    threshold_days: int = INACTIVE_DAYS_THRESHOLD,
) -> bool:
    if status != UserStatus.ACTIVE.value:
        return False
    if last_login_at is None:
        return True
    clock = now or utcnow()
    return (clock - last_login_at) >= timedelta(days=threshold_days)


def summarize_users(
    users: list[dict[str, Any]], *, now: Optional[datetime] = None
) -> dict[str, Any]:
    clock = now or utcnow()
    by_role = {UserRole.OWNER.value: 0, UserRole.ADMIN.value: 0, UserRole.SALESREP.value: 0}
    pending = 0
    inactive = 0
    for u in users:
        role = normalize_role(u.get("role"))
        by_role[role] = by_role.get(role, 0) + 1
        status = str(u.get("status") or UserStatus.ACTIVE.value)
        if status == UserStatus.INVITED.value:
            pending += 1
        last = u.get("last_login_at")
        last_dt = (
            last
            if isinstance(last, datetime)
            else parse_iso(last if isinstance(last, str) else None)
        )
        if is_inactive(last_dt, status=status, now=clock):
            inactive += 1
    total = len(users)
    parts = []
    if by_role[UserRole.OWNER.value]:
        n = by_role[UserRole.OWNER.value]
        parts.append(f"{n} owner" if n == 1 else f"{n} owners")
    if by_role[UserRole.ADMIN.value]:
        n = by_role[UserRole.ADMIN.value]
        parts.append(f"{n} admin" if n == 1 else f"{n} admins")
    if by_role[UserRole.SALESREP.value]:
        n = by_role[UserRole.SALESREP.value]
        parts.append(f"{n} salesrep" if n == 1 else f"{n} salesreps")
    return {
        "total": total,
        "by_role": by_role,
        "pending_invitations": pending,
        "inactive_30d": inactive,
        "headline": ", ".join(parts) if parts else "No users yet",
    }


def sort_users(
    users: list[dict[str, Any]],
    *,
    sort_key: str = "name",
    descending: bool = False,
) -> list[dict[str, Any]]:
    key = sort_key or "name"

    def _val(u: dict[str, Any]) -> Any:
        if key == "email":
            return (u.get("email") or "").lower()
        if key == "role":
            return normalize_role(u.get("role"))
        if key == "status":
            return str(u.get("status") or "")
        if key == "last_login":
            raw = u.get("last_login_at")
            if isinstance(raw, datetime):
                return raw
            parsed = parse_iso(raw if isinstance(raw, str) else None)
            return parsed or datetime.min.replace(tzinfo=timezone.utc)
        if key == "stores":
            stores = u.get("assigned_store_names") or u.get("assigned_store_ids") or []
            return ",".join(str(s) for s in stores).lower()
        return (u.get("name") or "").lower()

    return sorted(users, key=_val, reverse=descending)


def filter_users(
    users: list[dict[str, Any]],
    *,
    query: str = "",
    role: Optional[str] = None,
    store_id: Optional[str] = None,
    status: Optional[str] = None,
) -> list[dict[str, Any]]:
    q = (query or "").strip().lower()
    role_f = normalize_role(role) if role and role != "all" else None
    status_f = status if status and status != "all" else None
    store_f = store_id if store_id and store_id != "all" else None
    out: list[dict[str, Any]] = []
    for u in users:
        if role_f and normalize_role(u.get("role")) != role_f:
            continue
        if status_f and str(u.get("status") or "") != status_f:
            continue
        if store_f:
            ids = [str(x) for x in (u.get("assigned_store_ids") or [])]
            if store_f not in ids:
                continue
        if q:
            hay = f"{u.get('name') or ''} {u.get('email') or ''}".lower()
            if q not in hay:
                continue
        out.append(u)
    return out


def sort_stores(
    stores: list[dict[str, Any]],
    *,
    sort_key: str = "name",
    descending: bool = False,
) -> list[dict[str, Any]]:
    key = sort_key or "name"

    def _val(s: dict[str, Any]) -> Any:
        if key == "region":
            return (s.get("region_name") or "").lower()
        if key == "status":
            return str(s.get("status") or "")
        if key == "created_at":
            raw = s.get("created_at")
            if isinstance(raw, datetime):
                return raw
            return parse_iso(raw if isinstance(raw, str) else None) or datetime.min.replace(
                tzinfo=timezone.utc
            )
        if key == "admins":
            return len(s.get("assigned_admin_ids") or [])
        return (s.get("name") or "").lower()

    return sorted(stores, key=_val, reverse=descending)


def filter_stores(
    stores: list[dict[str, Any]],
    *,
    query: str = "",
    region_id: Optional[str] = None,
    status: Optional[str] = None,
    show_archived: bool = False,
) -> list[dict[str, Any]]:
    q = (query or "").strip().lower()
    region_f = region_id if region_id and region_id != "all" else None
    status_f = status if status and status != "all" else None
    out: list[dict[str, Any]] = []
    for s in stores:
        st = str(s.get("status") or "")
        if not show_archived and st == "archived" and status_f != "archived":
            continue
        if status_f and st != status_f:
            continue
        if region_f and str(s.get("region_id") or "") != region_f:
            continue
        if q and q not in (s.get("name") or "").lower():
            continue
        out.append(s)
    return out


def merge_region_warning(source_name: str, target_name: str, store_count: int) -> str:
    return (
        f"Merging “{source_name}” into “{target_name}” will regroup {store_count} "
        f"store{'s' if store_count != 1 else ''} and may break historical benchmarking continuity "
        f"for the old region label."
    )


def relative_sync_phrase(
    last_sync_at: Optional[datetime], *, now: Optional[datetime] = None
) -> str:
    if last_sync_at is None:
        return "Never synced"
    clock = now or utcnow()
    delta = clock - last_sync_at
    secs = int(delta.total_seconds())
    if secs < 60:
        return "Last synced just now"
    mins = secs // 60
    if mins < 60:
        return f"Last synced {mins} minute{'s' if mins != 1 else ''} ago"
    hours = mins // 60
    if hours < 48:
        return f"Last synced {hours} hour{'s' if hours != 1 else ''} ago"
    days = hours // 24
    return f"Last synced {days} day{'s' if days != 1 else ''} ago"


def sync_health_line(
    *,
    processed: int,
    failed: int,
    failure_reasons: list[str],
) -> Optional[str]:
    if failed <= 0:
        return None
    ok = max(0, processed - failed)
    reason = failure_reasons[0] if failure_reasons else "unknown errors"
    return (
        f"{ok} of {processed} records synced successfully. "
        f"{failed} record{'s' if failed != 1 else ''} failed due to {reason} — view details."
    )


def filter_sync_log(
    events: list[dict[str, Any]],
    *,
    status: Optional[str] = None,
    start: Optional[datetime] = None,
    end: Optional[datetime] = None,
) -> list[dict[str, Any]]:
    status_f = status if status and status != "all" else None
    out: list[dict[str, Any]] = []
    for e in events:
        if status_f and str(e.get("status") or "") != status_f:
            continue
        ts = e.get("timestamp")
        ts_dt = ts if isinstance(ts, datetime) else parse_iso(ts if isinstance(ts, str) else None)
        if start and ts_dt and ts_dt < start:
            continue
        if end and ts_dt and ts_dt > end:
            continue
        out.append(e)
    return out


def sort_by_timestamp_desc(
    items: list[dict[str, Any]],
    *,
    get_ts: Callable[[dict[str, Any]], Any] = lambda x: x.get("timestamp"),
) -> list[dict[str, Any]]:
    def _key(item: dict[str, Any]) -> datetime:
        raw = get_ts(item)
        if isinstance(raw, datetime):
            return raw
        return parse_iso(raw if isinstance(raw, str) else None) or datetime.min.replace(
            tzinfo=timezone.utc
        )

    return sorted(items, key=_key, reverse=True)
