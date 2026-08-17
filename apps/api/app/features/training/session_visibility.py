"""Which training sessions belong in history / analytics lists."""

from __future__ import annotations

from typing import Optional


def is_visible_practice_session(
    *,
    status: Optional[str],
    duration_seconds: Optional[int],
    has_score: bool,
) -> bool:
    """Hide preview/cancel ghosts and abandoned rows; keep real scored or in-flight analysis."""
    st = (status or "").strip().lower()
    if st == "abandoned":
        return False
    duration = duration_seconds or 0
    if not has_score and duration <= 0:
        return False
    return True
