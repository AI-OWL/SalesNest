"""Insight card: deterministic metric diffs with plain template sentences (no LLM)."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.dashboard.types import DateRange
from app.models.profiles import Profile

from .schemas import InsightCardOut, InsightItemOut
from .service import metric_period_values
from .window import last_monday_on_or_before, prior_window

logger = logging.getLogger(__name__)

# Minimum absolute percent change to surface an insight.
MIN_MAGNITUDE = 5.0

METRIC_LABELS = {
    "close_rate": "Close rate",
    "hatch_completion_rate": "Hatch completion",
    "ramp_speed": "Ramp speed",
    "practice_activity": "Practice activity",
}


@dataclass
class InsightCandidate:
    metric_key: str
    metric_label: str
    current: float
    prior: float
    delta_pct: float
    sample_size: int
    unit: str = "percent"


def get_last_login_or_monday(db: Session, user_id: UUID) -> datetime:
    """Prefer admin last login when available; else last Monday 00:00 UTC."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    last_login = None
    if profile is not None:
        for attr in ("last_login_at", "last_seen_at", "updated_at"):
            val = getattr(profile, attr, None)
            if isinstance(val, datetime):
                last_login = val if val.tzinfo else val.replace(tzinfo=timezone.utc)
                break

    now = datetime.now(timezone.utc)
    if last_login is not None and last_login < now and (now - last_login) <= timedelta(days=21):
        return last_login

    monday = last_monday_on_or_before(now.date())
    return datetime.combine(monday, datetime.min.time(), tzinfo=timezone.utc)


def phrase_candidate(c: InsightCandidate) -> str:
    direction = "up" if c.delta_pct > 0 else "down"
    if c.unit == "weeks":
        return (
            f"{direction} {abs(c.delta_pct):.0f}% "
            f"({c.current:.1f} weeks vs {c.prior:.1f} weeks prior)."
        )
    return f"{direction} {abs(c.delta_pct):.0f}% " f"({c.current:.1f} vs {c.prior:.1f} prior)."


def compute_insight_candidates(
    db: Session,
    org_id: UUID,
    since: datetime,
) -> list[InsightCandidate]:
    end = datetime.now(timezone.utc).date()
    start = since.date() if since.tzinfo else since.replace(tzinfo=timezone.utc).date()
    if start > end:
        start = end
    window = DateRange(start=start, end=end)
    prior = prior_window(window)

    candidates: list[InsightCandidate] = []
    for key, label in METRIC_LABELS.items():
        cur, cur_n = metric_period_values(db, org_id, key, window)
        prv, prv_n = metric_period_values(db, org_id, key, prior)
        if cur is None or prv is None or cur_n == 0 or prv_n == 0:
            continue
        if abs(prv) < 1e-9:
            continue
        delta_pct = ((cur - prv) / abs(prv)) * 100.0
        if abs(delta_pct) < MIN_MAGNITUDE:
            continue
        unit = "weeks" if key == "ramp_speed" else "percent"
        candidates.append(
            InsightCandidate(
                metric_key=key,
                metric_label=label,
                current=cur,
                prior=prv,
                delta_pct=round(delta_pct, 1),
                sample_size=cur_n + prv_n,
                unit=unit,
            )
        )

    candidates.sort(key=lambda c: -abs(c.delta_pct))
    return candidates[:3]


async def generate_insight_card(
    db: Session,
    *,
    org_id: UUID,
    user_id: UUID,
) -> InsightCardOut:
    since = get_last_login_or_monday(db, user_id)
    candidates = compute_insight_candidates(db, org_id, since)
    generated_at = datetime.now(timezone.utc)

    if not candidates:
        since_label = since.strftime("%b %d")
        return InsightCardOut(
            items=[],
            generated_at=generated_at,
            since=since,
            empty_message=f"No major changes since {since_label}. Steady as usual.",
            sample_size=0,
        )

    items = [
        InsightItemOut(
            label=c.metric_label,
            sentence=phrase_candidate(c),
            metric_key=c.metric_key,
        )
        for c in candidates
    ]

    return InsightCardOut(
        items=items,
        generated_at=generated_at,
        since=since,
        empty_message=None,
        sample_size=sum(c.sample_size for c in candidates),
    )
