"""One Pulse line on a prep nudge, and only when the card is recent and relevant."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import settings

from .algorithms import best_pulse_attachment
from .repository import PulseRepository


def attachment_for_prep(db: Session, *, organization_id: UUID, notes: str) -> str | None:
    repo = PulseRepository(db)
    industry = repo.industry_for(organization_id)
    if not industry:
        return None
    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=settings.PULSE_NUDGE_MAX_AGE_HOURS)
    rows = repo.recent_market_for_nudge(industry, since)
    candidates = [
        {
            "headline": row.headline,
            "relevance_score": row.relevance_score,
            "at": row.published_at or row.retrieved_at,
            "tokens": (row.headline or "").split()[:6],
        }
        for row in rows
    ]
    chosen = best_pulse_attachment(
        candidates,
        notes=notes,
        now=now,
        max_age_hours=settings.PULSE_NUDGE_MAX_AGE_HOURS,
        threshold=settings.PULSE_NUDGE_RELEVANCE,
    )
    if chosen is None:
        return None
    return chosen["headline"]
