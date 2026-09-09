"""Pure algorithms for digest feed, action queue, and alerts trust metrics."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Iterable, Optional, Sequence, TypeVar

from .types import DAY_GROUP_ORDER, PIN_SEVERITY_THRESHOLD, TopicCategory

T = TypeVar("T")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def relative_day_bucket(ts: datetime, *, now: Optional[datetime] = None) -> str:
    """Group a timestamp into Today / Yesterday / This week / Earlier."""
    now = ensure_aware(now or utcnow())
    ts = ensure_aware(ts)
    today = now.date()
    d = ts.date()
    if d == today:
        return "today"
    if d == today - timedelta(days=1):
        return "yesterday"
    # Monday-start week containing `today`
    week_start = today - timedelta(days=today.weekday())
    if d >= week_start:
        return "this_week"
    return "earlier"


def day_group_label(bucket: str) -> str:
    return {
        "today": "Today",
        "yesterday": "Yesterday",
        "this_week": "This week",
        "earlier": "Earlier",
    }.get(bucket, "Earlier")


def is_sticky_pinned(
    *,
    read_status: str,
    severity: int,
    snooze_until: Optional[datetime],
    now: Optional[datetime] = None,
) -> bool:
    """High-impact unread items stick above chronology until read or snoozed."""
    now = ensure_aware(now or utcnow())
    if snooze_until and ensure_aware(snooze_until) > now:
        return False
    return read_status == "unread" and severity >= PIN_SEVERITY_THRESHOLD


def sort_digest_entries(
    entries: Sequence[T],
    *,
    get_read_status: Callable[[T], str],
    get_severity: Callable[[T], int],
    get_timestamp: Callable[[T], datetime],
    get_id: Callable[[T], Any],
    get_snooze_until: Callable[[T], Optional[datetime]],
    now: Optional[datetime] = None,
) -> list[T]:
    """
    Reverse-chronological with sticky pin of high-severity unread items.

    Pin order among pinned: higher severity first, then newer.
    Unpinned: newest first.
    """
    now = ensure_aware(now or utcnow())

    def key(entry: T) -> tuple:
        snooze = get_snooze_until(entry)
        pinned = is_sticky_pinned(
            read_status=get_read_status(entry),
            severity=int(get_severity(entry)),
            snooze_until=snooze,
            now=now,
        )
        ts = ensure_aware(get_timestamp(entry))
        sev = int(get_severity(entry))
        eid = str(get_id(entry))
        # pinned=True sorts first → use 0 for pinned, 1 for unpinned
        # within pinned: higher severity first → negate severity
        # then newest first → negate timestamp via inversion using epoch seconds
        return (
            0 if pinned else 1,
            -sev if pinned else 0,
            -ts.timestamp(),
            eid,
        )

    return sorted(entries, key=key)


def group_digest_by_day(
    entries: Sequence[T],
    *,
    get_timestamp: Callable[[T], datetime],
    now: Optional[datetime] = None,
) -> list[tuple[str, list[T]]]:
    """Preserve input order; emit non-empty day groups in canonical order."""
    now = ensure_aware(now or utcnow())
    buckets: dict[str, list[T]] = {k: [] for k in DAY_GROUP_ORDER}
    for entry in entries:
        bucket = relative_day_bucket(get_timestamp(entry), now=now)
        buckets[bucket].append(entry)
    return [(day_group_label(k), buckets[k]) for k in DAY_GROUP_ORDER if buckets[k]]


def filter_digest(
    entries: Sequence[T],
    *,
    store_ids: Optional[set[str]],
    topics: Optional[set[str]],
    status: str,
    query: str,
    get_store_id: Callable[[T], Any],
    get_topic: Callable[[T], str],
    get_read_status: Callable[[T], str],
    get_snooze_until: Callable[[T], Optional[datetime]],
    get_text: Callable[[T], str],
    now: Optional[datetime] = None,
) -> list[T]:
    now = ensure_aware(now or utcnow())
    q = (query or "").strip().lower()
    out: list[T] = []
    for e in entries:
        if store_ids and str(get_store_id(e)) not in store_ids:
            continue
        if topics and str(get_topic(e)) not in topics:
            continue
        snooze = get_snooze_until(e)
        is_snoozed = bool(snooze and ensure_aware(snooze) > now)
        read_status = get_read_status(e)
        if status == "unread" and (read_status != "unread" or is_snoozed):
            continue
        if status == "snoozed" and not is_snoozed:
            continue
        if status == "all" and is_snoozed:
            # Active feed hides snoozed until they resurface
            continue
        if q:
            hay = get_text(e).lower()
            if q not in hay:
                continue
        out.append(e)
    return out


def sort_action_queue(
    items: Sequence[T],
    *,
    get_expires_at: Callable[[T], Optional[datetime]],
    get_impact: Callable[[T], Optional[float]],
    get_id: Callable[[T], Any],
    now: Optional[datetime] = None,
) -> list[T]:
    """Urgency (sooner expiry first) then impact descending; null expiry last among pending."""
    now = ensure_aware(now or utcnow())
    far = now + timedelta(days=3650)

    def key(item: T) -> tuple:
        exp = get_expires_at(item)
        exp_aware = ensure_aware(exp) if exp else far
        impact = float(get_impact(item) or 0)
        return (exp_aware.timestamp(), -impact, str(get_id(item)))

    return sorted(items, key=key)


def resolution_summary(
    records: Sequence[T],
    *,
    get_outcome: Callable[[T], str],
    get_days_open: Callable[[T], Any],
    get_resolved_at: Callable[[T], Any],
    within_days: int = 14,
) -> dict[str, float]:
    """
    Trust strip metrics:
    - resolution_rate_within_window: % of closed flags resolved within `within_days`
    - avg_days_to_resolution: mean daysOpen among resolved
    - recurrence_rate: % of records marked recurred (or linked recurrence)
    """
    total = len(records)
    if total == 0:
        return {
            "resolution_rate_within_window": 0.0,
            "avg_days_to_resolution": 0.0,
            "recurrence_rate": 0.0,
            "resolved_count": 0,
            "total_count": 0,
        }

    resolved_days: list[float] = []
    resolved_within = 0
    recurred = 0
    for r in records:
        outcome = str(get_outcome(r))
        if outcome == "recurred":
            recurred += 1
        if outcome == "resolved" or get_resolved_at(r) is not None:
            days = float(get_days_open(r) or 0)
            resolved_days.append(days)
            if days <= within_days:
                resolved_within += 1

    resolved_n = len(resolved_days)
    return {
        "resolution_rate_within_window": round(
            (resolved_within / total) * 100 if total else 0.0, 1
        ),
        "avg_days_to_resolution": round(
            (sum(resolved_days) / resolved_n) if resolved_n else 0.0, 1
        ),
        "recurrence_rate": round((recurred / total) * 100 if total else 0.0, 1),
        "resolved_count": resolved_n,
        "total_count": total,
    }


def detect_recurrence(
    prior_records: Iterable[T],
    *,
    store_id: str,
    alert_type: str,
    raised_at: datetime,
    get_store_id: Callable[[T], Any],
    get_alert_type: Callable[[T], str],
    get_date: Callable[[T], datetime],
    get_outcome: Callable[[T], str],
    get_id: Callable[[T], Any],
    window_days: int = 60,
) -> Optional[str]:
    """
    If the same alert type at the same store was previously resolved within
    `window_days`, return that prior record id (recurrence link).
    """
    raised = ensure_aware(raised_at)
    window_start = raised - timedelta(days=window_days)
    candidates: list[tuple[datetime, str]] = []
    for r in prior_records:
        if str(get_store_id(r)) != store_id:
            continue
        if str(get_alert_type(r)) != alert_type:
            continue
        if str(get_outcome(r)) not in {"resolved", "expired_no_action"}:
            continue
        d = ensure_aware(get_date(r))
        if window_start <= d < raised:
            candidates.append((d, str(get_id(r))))
    if not candidates:
        return None
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates[0][1]


def topic_for_risk_type(risk_type: str) -> str:
    t = (risk_type or "").lower()
    if "turnover" in t:
        return TopicCategory.TURNOVER.value
    if "revenue" in t or "csi" in t or "sale" in t:
        return TopicCategory.REVENUE.value
    if "ramp" in t or "readiness" in t or "module" in t or "training" in t or "dna" in t:
        return TopicCategory.TRAINING.value
    return TopicCategory.PEOPLE.value


def parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return ensure_aware(datetime.fromisoformat(str(value).replace("Z", "+00:00")))
    except ValueError:
        return None


def date_in_range(
    ts: datetime,
    *,
    start: Optional[date],
    end: Optional[date],
) -> bool:
    d = ensure_aware(ts).date()
    if start and d < start:
        return False
    if end and d > end:
        return False
    return True
