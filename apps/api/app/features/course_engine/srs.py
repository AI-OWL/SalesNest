"""SM-2 scheduler for course flashcards."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict

QUALITY = {"again": 1, "hard": 3, "good": 4, "easy": 5}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def schedule_sm2(
    card: Dict[str, Any], rating: str, *, now: datetime | None = None
) -> Dict[str, Any]:
    """Return updated SRS fields. `again` resets; `good`/`easy` advance interval."""
    if rating not in QUALITY:
        raise ValueError("rating must be again, hard, good, or easy")
    now = now or _utcnow()
    srs = dict(card.get("srs") or {})
    reps = int(srs.get("reps") or 0)
    interval = int(srs.get("intervalDays") or 0)
    ease = float(srs.get("easeFactor") or 2.5)
    quality = QUALITY[rating]

    if quality < 3:
        reps = 0
        interval = 1
    else:
        if reps == 0:
            interval = 1
        elif reps == 1:
            interval = 6
        else:
            interval = max(1, round(interval * ease))
        reps += 1
        if rating == "easy":
            interval = max(interval, round(interval * 1.3))
        if rating == "hard":
            interval = max(1, round(interval * 0.8) if interval > 1 else 1)

    ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    ease = max(1.3, round(ease, 2))
    due = now + timedelta(days=interval)
    return {
        "reps": reps,
        "intervalDays": interval,
        "easeFactor": ease,
        "dueAt": due.isoformat(),
    }
