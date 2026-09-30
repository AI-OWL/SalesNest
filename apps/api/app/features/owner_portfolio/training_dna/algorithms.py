"""Pure algorithms for Training & Company Information (freshness, flags, heatmap)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Optional, Sequence, TypeVar

from .types import (
    AGING_DAYS,
    MODULE_MIN_COMPLETIONS,
    MODULE_MULTI_STORE_MIN,
    MODULE_RECENT_DAYS,
    MODULE_UNADOPTED_DAYS,
    MODULE_WEAK_PASS_RATE,
    OBJECTION_MIN_ATTEMPTS,
    OBJECTION_MODERATE_PASS_RATE,
    OBJECTION_TREND_EPS,
    OBJECTION_WEAK_PASS_RATE,
    STALE_DAYS,
    FrequencyTrend,
    FreshnessReasonType,
    FreshnessStatus,
    HeatCellLevel,
    SuggestedActionRoute,
)

T = TypeVar("T")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def parse_iso(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return ensure_aware(datetime.fromisoformat(str(value).replace("Z", "+00:00")))
    except ValueError:
        return None


def days_since(ts: datetime, *, now: Optional[datetime] = None) -> int:
    now = ensure_aware(now or utcnow())
    return max(0, (now.date() - ensure_aware(ts).date()).days)


def compute_freshness(
    *,
    last_edited_at: Optional[datetime],
    has_content: bool,
    signal_detail: Optional[str] = None,
    signal_detected_at: Optional[datetime] = None,
    aging_days: int = AGING_DAYS,
    stale_days: int = STALE_DAYS,
    now: Optional[datetime] = None,
) -> tuple[str, Optional[dict[str, Any]]]:
    """
    Return (freshness_status, freshness_reason|None).

    Signal-based staleness wins over pure time aging when an external change
    landed after the last content edit. Gap items have no edit clock.
    """
    now = ensure_aware(now or utcnow())
    if not has_content or last_edited_at is None:
        return FreshnessStatus.GAP.value, {
            "type": FreshnessReasonType.TIME_BASED.value,
            "detail": "No content yet — nothing for modules or roleplay to reference.",
        }

    edited = ensure_aware(last_edited_at)
    age = days_since(edited, now=now)

    # Signal-based: market/product change after last edit → stale (urgent)
    if signal_detail and signal_detected_at:
        detected = ensure_aware(signal_detected_at)
        if detected > edited:
            signal_age = days_since(detected, now=now)
            return FreshnessStatus.STALE.value, {
                "type": FreshnessReasonType.SIGNAL_BASED.value,
                "detail": (
                    f"Flagged stale — {signal_detail} "
                    f"{signal_age} day{'s' if signal_age != 1 else ''} ago, "
                    f"this section last updated {age} day{'s' if age != 1 else ''} ago."
                ),
            }

    if age >= stale_days:
        return FreshnessStatus.STALE.value, {
            "type": FreshnessReasonType.TIME_BASED.value,
            "detail": (
                f"Flagged stale — untouched for {age} days " f"(threshold {stale_days} days)."
            ),
        }
    if age >= aging_days:
        return FreshnessStatus.AGING.value, {
            "type": FreshnessReasonType.TIME_BASED.value,
            "detail": (f"Aging — last updated {age} days ago " f"(amber after {aging_days} days)."),
        }
    return FreshnessStatus.CURRENT.value, None


def portfolio_freshness_pct(
    items: Sequence[T],
    *,
    get_status: Callable[[T], str],
) -> dict[str, Any]:
    """Overall % current (excluding pure gaps from the denominator of 'tracked')."""
    statuses = [str(get_status(i)) for i in items]
    tracked = [s for s in statuses if s != FreshnessStatus.GAP.value]
    current = sum(1 for s in tracked if s == FreshnessStatus.CURRENT.value)
    aging = sum(1 for s in tracked if s == FreshnessStatus.AGING.value)
    stale = sum(1 for s in tracked if s == FreshnessStatus.STALE.value)
    gaps = sum(1 for s in statuses if s == FreshnessStatus.GAP.value)
    total_tracked = len(tracked)
    pct = round((current / total_tracked) * 100) if total_tracked else 0
    return {
        "freshness_pct": pct,
        "current_count": current,
        "aging_count": aging,
        "stale_count": stale,
        "gap_count": gaps,
        "tracked_count": total_tracked,
        "total_count": len(statuses),
    }


def count_by_category(
    items: Sequence[T],
    *,
    get_category: Callable[[T], str],
) -> dict[str, int]:
    out: dict[str, int] = {}
    for item in items:
        cat = str(get_category(item))
        out[cat] = out.get(cat, 0) + 1
    return out


def customization_summary(
    customizations: Sequence[dict[str, Any]],
) -> dict[str, int]:
    total = len(customizations)
    customized = sum(1 for c in customizations if c.get("is_customized"))
    return {"customized": customized, "total": total}


def stores_behind_master(
    customizations: Sequence[dict[str, Any]],
    *,
    master_edited_at: datetime,
) -> list[dict[str, Any]]:
    """
    Flag stores that customized before the latest master update and never
    re-synced — silent drift after a central edit.
    """
    master = ensure_aware(master_edited_at)
    drifted: list[dict[str, Any]] = []
    for row in customizations:
        if not row.get("is_customized"):
            continue
        customized_at = (
            parse_iso(row.get("customized_at"))
            if isinstance(row.get("customized_at"), str)
            else row.get("customized_at")
        )
        if customized_at is None:
            drifted.append(
                {
                    **row,
                    "behind_master": True,
                    "drift_reason": (
                        "Customized, but no customization timestamp — cannot confirm inheritance."
                    ),
                }
            )
            continue
        custom_ts = ensure_aware(customized_at)
        if custom_ts < master:
            days = days_since(custom_ts, now=master)
            drifted.append(
                {
                    **row,
                    "behind_master": True,
                    "drift_reason": (
                        f"Store last customized {days} day{'s' if days != 1 else ''} "
                        f"before the latest master update — content may be behind."
                    ),
                }
            )
    return drifted


def evaluate_module_flag(
    *,
    store_performance: Sequence[dict[str, Any]],
    weak_threshold: float = MODULE_WEAK_PASS_RATE,
    min_stores: int = MODULE_MULTI_STORE_MIN,
) -> tuple[bool, Optional[str]]:
    """
    Multi-store low pass rate → content/design problem (flag here).
    Single-store weakness is a people problem — do NOT flag here.
    """
    weak_stores = [
        s
        for s in store_performance
        if float(s.get("roleplay_pass_rate") or 0) < weak_threshold
        and int(s.get("completions") or 0) >= MODULE_MIN_COMPLETIONS
    ]
    total_active = sum(
        1 for s in store_performance if s.get("is_active") or int(s.get("completions") or 0) > 0
    )
    if len(weak_stores) < min_stores:
        return False, None
    n = len(weak_stores)
    denom = total_active or len(store_performance)
    return True, (
        f"Flagged: pass rate below {weak_threshold:.0f}% at {n} of {denom} stores — "
        f"likely a module design issue, not a rep issue."
    )


def evaluate_module_unadopted(
    *,
    published_at: datetime,
    adoption_count: int,
    now: Optional[datetime] = None,
    unadopted_days: int = MODULE_UNADOPTED_DAYS,
) -> tuple[bool, Optional[str]]:
    now = ensure_aware(now or utcnow())
    age = days_since(published_at, now=now)
    if adoption_count > 0:
        return False, None
    if age < unadopted_days:
        return False, None
    return True, (
        f"Published {age} days ago, not yet assigned to any store — "
        f"unused content is its own kind of decay."
    )


def evaluate_module_gathering(
    *,
    total_completions: int,
    min_completions: int = MODULE_MIN_COMPLETIONS,
) -> tuple[bool, Optional[str]]:
    if total_completions >= min_completions:
        return False, None
    return True, (
        f"Gathering performance data — check back after {min_completions}+ completions "
        f"(currently {total_completions})."
    )


def is_recently_updated(
    last_updated_at: datetime,
    *,
    now: Optional[datetime] = None,
    within_days: int = MODULE_RECENT_DAYS,
) -> bool:
    return days_since(last_updated_at, now=now or utcnow()) <= within_days


def trend_delta(series: Sequence[float]) -> float:
    """Last-minus-first pct-point change over a sparkline."""
    if len(series) < 2:
        return 0.0
    return round(float(series[-1]) - float(series[0]), 1)


def trend_direction(
    series: Sequence[float],
    *,
    eps: float = OBJECTION_TREND_EPS,
) -> str:
    delta = trend_delta(series)
    if delta >= eps:
        return "rising"
    if delta <= -eps:
        return "falling"
    return "stable"


def frequency_trend_from_series(
    series: Sequence[float],
    *,
    eps: float = OBJECTION_TREND_EPS,
) -> str:
    direction = trend_direction(series, eps=eps)
    if direction == "rising":
        return FrequencyTrend.RISING.value
    if direction == "falling":
        return FrequencyTrend.FALLING.value
    return FrequencyTrend.STABLE.value


def heatmap_cell_level(
    *,
    pass_rate: Optional[float],
    attempt_volume: int,
    min_attempts: int = OBJECTION_MIN_ATTEMPTS,
    weak: float = OBJECTION_WEAK_PASS_RATE,
    moderate: float = OBJECTION_MODERATE_PASS_RATE,
) -> str:
    if attempt_volume < min_attempts or pass_rate is None:
        return HeatCellLevel.INSUFFICIENT.value
    rate = float(pass_rate)
    if rate < weak:
        return HeatCellLevel.WEAK.value
    if rate < moderate:
        return HeatCellLevel.MODERATE.value
    return HeatCellLevel.STRONG.value


def portfolio_avg(values: Sequence[float]) -> float:
    nums = [float(v) for v in values]
    if not nums:
        return 0.0
    return round(sum(nums) / len(nums), 1)


def count_weak_stores(
    store_performance: Sequence[dict[str, Any]],
    *,
    min_attempts: int = OBJECTION_MIN_ATTEMPTS,
    weak: float = OBJECTION_WEAK_PASS_RATE,
) -> int:
    n = 0
    for s in store_performance:
        level = heatmap_cell_level(
            pass_rate=s.get("pass_rate"),
            attempt_volume=int(s.get("attempt_volume") or 0),
            min_attempts=min_attempts,
            weak=weak,
        )
        if level == HeatCellLevel.WEAK.value:
            n += 1
    return n


def suggest_objection_action(
    *,
    weak_store_count: int,
    total_stores: int,
    store_pass_rate: Optional[float],
    store_level: str,
    weak_rep_count: int,
) -> dict[str, Any]:
    """
    People issue (one store) → Coaching & Actions.
    Systemic (many stores) → Hatch Module Library.
    """
    systemic = weak_store_count >= MODULE_MULTI_STORE_MIN and (
        total_stores > 0 and weak_store_count / total_stores >= 0.4
    )
    if systemic or (
        weak_store_count >= MODULE_MULTI_STORE_MIN and store_level == HeatCellLevel.WEAK.value
    ):
        return {
            "route": SuggestedActionRoute.MODULE_LIBRARY.value,
            "label": (
                f"This objection is weak at {weak_store_count} of {total_stores} stores — "
                f"consider reviewing the related Hatch module."
            ),
        }
    if store_level == HeatCellLevel.WEAK.value and weak_rep_count > 0:
        return {
            "route": SuggestedActionRoute.COACHING.value,
            "label": (
                f"{weak_rep_count} rep{'s' if weak_rep_count != 1 else ''} at this store "
                f"would benefit from a targeted coaching session."
            ),
        }
    if store_level == HeatCellLevel.MODERATE.value:
        return {
            "route": SuggestedActionRoute.COACHING.value,
            "label": "Moderate weakness — spot-coach the lowest-scoring reps before it spreads.",
        }
    return {
        "route": SuggestedActionRoute.MODULE_LIBRARY.value,
        "label": "Performance looks healthy here — keep the related module current.",
    }


def filter_dna_items(
    items: Sequence[T],
    *,
    category: Optional[str],
    stale_only: bool,
    query: str,
    get_category: Callable[[T], str],
    get_status: Callable[[T], str],
    get_text: Callable[[T], str],
) -> list[T]:
    q = (query or "").strip().lower()
    out: list[T] = []
    for item in items:
        if category and str(get_category(item)) != category:
            continue
        status = str(get_status(item))
        if stale_only and status not in {
            FreshnessStatus.STALE.value,
            FreshnessStatus.AGING.value,
            FreshnessStatus.GAP.value,
        }:
            continue
        if q and q not in get_text(item).lower():
            continue
        out.append(item)
    return out


def sort_dna_by_urgency(
    items: Sequence[T],
    *,
    get_status: Callable[[T], str],
    get_reason_type: Callable[[T], Optional[str]],
    get_title: Callable[[T], str],
) -> list[T]:
    """Signal-based stale → time-based stale → aging → gap → current."""
    rank = {
        FreshnessStatus.STALE.value: 0,
        FreshnessStatus.AGING.value: 1,
        FreshnessStatus.GAP.value: 2,
        FreshnessStatus.CURRENT.value: 3,
    }

    def key(item: T) -> tuple:
        status = str(get_status(item))
        reason = get_reason_type(item)
        # signal_based more urgent within same status
        signal_boost = 0 if reason == FreshnessReasonType.SIGNAL_BASED.value else 1
        return (rank.get(status, 9), signal_boost, get_title(item).lower())

    return sorted(items, key=key)


def filter_modules(
    modules: Sequence[T],
    *,
    status: str,
    objection_type: Optional[str],
    product_line: Optional[str],
    onboarding_stage: Optional[str],
    query: str,
    get_flagged: Callable[[T], bool],
    get_unadopted: Callable[[T], bool],
    get_recent: Callable[[T], bool],
    get_tags: Callable[[T], dict[str, Any]],
    get_text: Callable[[T], str],
    now: Optional[datetime] = None,
) -> list[T]:
    _ = now
    q = (query or "").strip().lower()
    out: list[T] = []
    for m in modules:
        tags = get_tags(m) or {}
        if objection_type and str(tags.get("objection_type") or "") != objection_type:
            continue
        if product_line and str(tags.get("product_line") or "") != product_line:
            continue
        if onboarding_stage and str(tags.get("onboarding_stage") or "") != onboarding_stage:
            continue
        if status == "flagged" and not (get_flagged(m) or get_unadopted(m)):
            continue
        if status == "recently_updated" and not get_recent(m):
            continue
        if q and q not in get_text(m).lower():
            continue
        out.append(m)
    return out


def sort_modules_flagged_first(
    modules: Sequence[T],
    *,
    get_flagged: Callable[[T], bool],
    get_unadopted: Callable[[T], bool],
    get_pass_rate: Callable[[T], float],
    get_title: Callable[[T], str],
) -> list[T]:
    def key(m: T) -> tuple:
        flagged = 0 if get_flagged(m) else 1
        unadopted = 0 if get_unadopted(m) else 1
        return (flagged, unadopted, get_pass_rate(m), get_title(m).lower())

    return sorted(modules, key=key)


def sort_objections_weakest_first(
    categories: Sequence[T],
    *,
    get_avg: Callable[[T], float],
    get_weak_stores: Callable[[T], int],
    get_name: Callable[[T], str],
) -> list[T]:
    def key(c: T) -> tuple:
        return (get_avg(c), -get_weak_stores(c), get_name(c).lower())

    return sorted(categories, key=key)


def inline_diff_tokens(before: str, after: str) -> list[dict[str, str]]:
    """
    Simple word-level LCS diff for version history preview.
    Each token: {op: equal|delete|insert, text: ...}
    """
    a = (before or "").split()
    b = (after or "").split()
    if not a and not b:
        return []
    # DP LCS lengths
    n, m = len(a), len(b)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            if a[i] == b[j]:
                dp[i][j] = 1 + dp[i + 1][j + 1]
            else:
                dp[i][j] = max(dp[i + 1][j], dp[i][j + 1])
    tokens: list[dict[str, str]] = []
    i = j = 0
    while i < n and j < m:
        if a[i] == b[j]:
            tokens.append({"op": "equal", "text": a[i]})
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            tokens.append({"op": "delete", "text": a[i]})
            i += 1
        else:
            tokens.append({"op": "insert", "text": b[j]})
            j += 1
    while i < n:
        tokens.append({"op": "delete", "text": a[i]})
        i += 1
    while j < m:
        tokens.append({"op": "insert", "text": b[j]})
        j += 1
    return tokens


def spark_series(
    seed: int, base: float, n: int = 12, *, lo: float = 35.0, hi: float = 95.0
) -> list[float]:
    """Deterministic pseudo-random sparkline from an integer seed."""
    vals = [round(base, 1)]
    cur = base
    h = seed & 0xFFFFFFFF
    for i in range(1, n):
        delta = ((h >> ((i * 5) % 28)) % 9) - 4
        cur = max(lo, min(hi, cur + delta * 1.3))
        vals.append(round(cur, 1))
    return vals
