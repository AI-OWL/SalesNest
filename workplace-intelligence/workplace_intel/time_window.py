"""Resolve relative and absolute time windows for intelligence jobs."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple

# ISO-8601 start/end pair
ResolvedWindow = Tuple[Optional[str], Optional[str]]

_RELATIVE = {
    "last_1h": timedelta(hours=1),
    "last_24h": timedelta(hours=24),
    "last_7d": timedelta(days=7),
    "last_30d": timedelta(days=30),
    "last_90d": timedelta(days=90),
}


def _parse_relative_token(token: str) -> Optional[timedelta]:
    normalized = token.strip().lower().replace(" ", "")
    if normalized in _RELATIVE:
        return _RELATIVE[normalized]
    match = re.fullmatch(r"last_(\d+)(h|d)", normalized)
    if not match:
        return None
    amount = int(match.group(1))
    unit = match.group(2)
    if unit == "h":
        return timedelta(hours=amount)
    return timedelta(days=amount)


def resolve_time_window(
    *,
    time_window: Optional[str] = None,
    time_window_start: Optional[str] = None,
    time_window_end: Optional[str] = None,
) -> ResolvedWindow:
    """
    Prefer explicit ISO bounds when provided; otherwise resolve `time_window` tokens
    such as `last_24h`, `last_7d`, or `last_12h`.
    """
    if time_window_start or time_window_end:
        return (
            time_window_start or None,
            time_window_end or None,
        )

    if not time_window:
        return None, None

    delta = _parse_relative_token(time_window)
    if delta is None:
        raise ValueError(f"Unsupported time_window token: {time_window}")

    end = datetime.now(timezone.utc)
    start = end - delta
    return start.isoformat(), end.isoformat()
