"""
Voice training practice stats per rep (last N days) for owner dashboards.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from uuid import UUID

from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_text
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .monitoring_schemas import RepPracticeStats, TeamPracticeOverviewResponse

logger = logging.getLogger(__name__)


def _minutes(row: TrainingSession) -> int:
    d = row.duration_seconds
    if d is not None and int(d) > 0:
        return max(1, int(round(int(d) / 60)))
    return 0


async def _coaching_note(stats: dict) -> str:
    try:
        return await openai_chat_text(
            "You are a sales manager. Write 2 short sentences: what this rep is doing well and one focus area. "
            "Reference their numbers. Plain text only, no markdown.",
            f"Rep stats (last 30 days): {stats}",
            temperature=0.45,
        )
    except Exception as e:
        logger.warning("team_practice.coaching_llm_failed", error=str(e))
        return (
            f"{stats.get('sessions', 0)} practice sessions; "
            f"avg score {stats.get('avg') or 'n/a'}. Keep a steady rhythm."
        )


async def build_team_practice_overview(
    organization_id: UUID,
    *,
    days: int = 30,
    max_reps: int = 50,
) -> TeamPracticeOverviewResponse:
    days = max(7, min(days, 90))
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    with get_db_session() as db:
        profiles: List[Profile] = (
            db.query(Profile)
            .filter(Profile.organization_id == organization_id)
            .order_by(Profile.full_name.asc())
            .limit(max_reps)
            .all()
        )
        rep_rows: list[RepPracticeStats] = []
        score_accum: list[float] = []

        for p in profiles:
            role = (p.role or "").lower()
            if role in ("owner", "admin") and len(profiles) > 5:
                continue

            sessions = (
                db.query(TrainingSession)
                .options(joinedload(TrainingSession.scores))
                .filter(TrainingSession.user_id == p.id)
                .filter(TrainingSession.started_at >= cutoff)
                .all()
            )

            total_min = sum(_minutes(s) for s in sessions)
            scores: list[float] = []
            last_started: Optional[datetime] = None
            for s in sessions:
                if s.started_at and (last_started is None or s.started_at > last_started):
                    last_started = s.started_at
                sc = s.scores
                if sc is not None and sc.overall_score is not None:
                    scores.append(float(sc.overall_score))

            avg = round(sum(scores) / len(scores), 1) if scores else None
            if avg is not None:
                score_accum.append(avg)

            days_since = None
            if last_started:
                if last_started.tzinfo is None:
                    last_started = last_started.replace(tzinfo=timezone.utc)
                days_since = max(
                    0, (datetime.now(timezone.utc) - last_started).days
                )

            risk = None
            if days_since is not None and days_since >= 7:
                risk = "inactive"
            elif avg is not None and avg < 55 and len(sessions) >= 3:
                risk = "struggling"

            note_stats = {
                "name": p.full_name or p.email,
                "sessions": len(sessions),
                "avg": avg,
                "minutes": total_min,
                "days_since": days_since,
            }
            note = await _coaching_note(note_stats)

            rep_rows.append(
                RepPracticeStats(
                    user_id=str(p.id),
                    full_name=p.full_name,
                    email=p.email,
                    sessions_30d=len(sessions),
                    practice_minutes_30d=total_min,
                    avg_overall_score=avg,
                    days_since_last_practice=days_since,
                    coaching_note=note[:800],
                    risk_flag=risk,
                )
            )

        team_avg = round(sum(score_accum) / len(score_accum), 1) if score_accum else None
        return TeamPracticeOverviewResponse(reps=rep_rows, team_avg_score=team_avg)
