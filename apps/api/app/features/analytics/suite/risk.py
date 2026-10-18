"""Deterministic rep risk status from score trend + activity recency."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

RiskStatus = Literal["at_risk", "ramping", "on_track"]

# Days without activity before a non-ramping rep is treated as at-risk.
STALE_DAYS = 14
# Score drop (absolute points) that flags at-risk when coupled with low activity.
SCORE_DROP_THRESHOLD = 8.0
RAMP_MAX_WEEKS = 8.0


def compute_risk_status(
    *,
    score: Optional[float],
    prior_score: Optional[float],
    last_active_at: Optional[datetime],
    weeks_since_hire: Optional[float],
    graduated: bool,
    now: Optional[datetime] = None,
) -> RiskStatus:
    moment = now or datetime.now(timezone.utc)
    if last_active_at is not None and last_active_at.tzinfo is None:
        last_active_at = last_active_at.replace(tzinfo=timezone.utc)

    ramping = (not graduated) and (weeks_since_hire is None or weeks_since_hire <= RAMP_MAX_WEEKS)

    stale = False
    if last_active_at is None:
        stale = True
    else:
        stale = (moment - last_active_at) > timedelta(days=STALE_DAYS)

    dropping = (
        score is not None
        and prior_score is not None
        and (prior_score - score) >= SCORE_DROP_THRESHOLD
    )

    if stale or dropping:
        return "at_risk"
    if ramping:
        return "ramping"
    return "on_track"


def score_band(
    score: Optional[float], *, target: float = 70.0
) -> Literal["strong", "ok", "weak", "none"]:
    if score is None:
        return "none"
    if score >= target + 10:
        return "strong"
    if score >= target:
        return "ok"
    return "weak"
