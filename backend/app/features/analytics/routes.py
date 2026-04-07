"""Analytics endpoints for practice streak dashboard and heatmaps."""

from __future__ import annotations

from calendar import day_name
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.features.analytics.coach import (
    build_peer_comparison,
    build_session_micro_insight,
    build_session_prep_note,
)
from app.features.auth.routes import get_current_user
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

router = APIRouter()


def _uid(user) -> UUID:
    return UUID(str(user.id))


def _minutes_from_session(row: TrainingSession) -> int:
    d = row.duration_seconds
    if d is not None and int(d) > 0:
        return max(1, int(round(int(d) / 60)))
    return 0


@router.get("/weekly-report")
async def get_weekly_report(current_user=Depends(get_current_user)) -> Dict[str, Any]:
    """
    Last 7 days of voice practice: counts, minutes, scores, per-session list.
    Cached-friendly shape for /dashboard/streak.
    """
    uid = _uid(current_user)
    now = datetime.now(timezone.utc)
    week_end = now.date()
    week_start = week_end - timedelta(days=6)
    cutoff = datetime.combine(week_start, datetime.min.time()).replace(tzinfo=timezone.utc)

    with get_db_session() as db:
        rows = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.user_id == uid)
            .filter(TrainingSession.started_at >= cutoff)
            .order_by(TrainingSession.started_at.desc())
            .all()
        )

    sessions_by_day: Dict[str, int] = {day_name[i]: 0 for i in range(7)}
    score_sum_by_day: Dict[str, float] = defaultdict(float)
    score_cnt_by_day: Dict[str, int] = defaultdict(int)
    total_minutes = 0
    overall_scores: List[float] = []
    detail: List[Dict[str, Any]] = []

    for row in rows:
        started = row.started_at
        if started is None:
            continue
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        d = started.astimezone(timezone.utc).date()
        if d < week_start or d > week_end:
            continue

        dn = day_name[d.weekday()]
        sessions_by_day[dn] += 1
        mins = _minutes_from_session(row)
        total_minutes += mins

        sc: Optional[SessionScore] = row.scores
        ov: Optional[float] = None
        if sc is not None and sc.overall_score is not None:
            ov = float(sc.overall_score)
            overall_scores.append(ov)
            score_sum_by_day[dn] += ov
            score_cnt_by_day[dn] += 1

        title = None
        meta = row.session_metadata or {}
        if isinstance(meta, dict):
            title = meta.get("scenario_title") or meta.get("title")

        detail.append(
            {
                "session_id": str(row.id),
                "started_at": started.isoformat(),
                "minutes": mins,
                "overall_score": ov,
                "scenario_title": title,
                "status": row.status,
            }
        )

    avg_score = round(sum(overall_scores) / len(overall_scores), 1) if overall_scores else None
    avg_by_day: Dict[str, Optional[float]] = {}
    for dn in sessions_by_day:
        c = score_cnt_by_day[dn]
        avg_by_day[dn] = round(score_sum_by_day[dn] / c, 1) if c else None

    best_skill = "objection_handling"
    weakest_skill = "closing"
    if rows and rows[0].scores:
        s = rows[0].scores
        dims = [
            ("tonality", float(s.tonality_score) if s.tonality_score is not None else None),
            ("pacing", float(s.pacing_score) if s.pacing_score is not None else None),
            (
                "objection_handling",
                (
                    float(s.objection_handling_score)
                    if s.objection_handling_score is not None
                    else None
                ),
            ),
            (
                "talk_listen_ratio",
                float(s.talk_listen_ratio) if s.talk_listen_ratio is not None else None,
            ),
        ]
        filled = [(k, v) for k, v in dims if v is not None]
        if filled:
            best_skill = max(filled, key=lambda x: x[1])[0]
            weakest_skill = min(filled, key=lambda x: x[1])[0]

    summary_bits: List[str] = []
    if len(rows) == 0:
        summary_bits.append(
            "No practice sessions in the last 7 days — pick a scenario and run a short call."
        )
    else:
        summary_bits.append(
            f"You completed {len(rows)} session(s) totaling about {total_minutes} minutes this week."
        )
        if avg_score is not None:
            summary_bits.append(f"Average overall score: {avg_score}.")

    return {
        "user_id": str(uid),
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "total_practice_minutes": total_minutes,
        "total_sessions": len(rows),
        "avg_overall_score": avg_score,
        "sessions_by_day": sessions_by_day,
        "avg_score_by_day": avg_by_day,
        "best_skill": best_skill,
        "weakest_skill": weakest_skill,
        "sessions_detail": detail[:50],
        "ai_narrative": {
            "summary": " ".join(summary_bits),
            "performance_narrative": summary_bits[0] if summary_bits else "",
            "time_insight": "Try practicing at the same time each day to build a habit.",
            "skill_spotlight": f"Recent scores suggest focusing on {weakest_skill.replace('_', ' ')}.",
            "one_thing": "Add one 10-minute practice block tomorrow morning.",
            "encouragement": "Consistency beats intensity — small reps compound.",
        },
    }


@router.get("/practice-heatmap")
async def get_practice_heatmap(
    days: int = Query(90, ge=7, le=366),
    current_user=Depends(get_current_user),
) -> Dict[str, Any]:
    """Daily practice minutes for calendar heatmap (last `days`)."""
    uid = _uid(current_user)
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)

    with get_db_session() as db:
        rows = (
            db.query(TrainingSession)
            .filter(TrainingSession.user_id == uid)
            .filter(TrainingSession.started_at >= cutoff)
            .all()
        )

    by_date: Dict[str, int] = defaultdict(int)
    for row in rows:
        started = row.started_at
        if started is None:
            continue
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        ds = started.astimezone(timezone.utc).date().isoformat()
        by_date[ds] += _minutes_from_session(row)

    cells = [{"date": d, "minutes": m} for d, m in sorted(by_date.items())]
    return {"days": days, "cells": cells}


class SessionPrepBody(BaseModel):
    scenario_title: Optional[str] = Field(default=None, max_length=500)


class SessionMicroInsightBody(BaseModel):
    session_id: str = Field(..., min_length=8, max_length=80)


@router.post("/session-prep-note")
async def post_session_prep_note(
    body: SessionPrepBody,
    current_user=Depends(get_current_user),
) -> Dict[str, str]:
    """Cached LLM prep line before a practice call (per user + day + scenario)."""
    return await build_session_prep_note(str(current_user.id), body.scenario_title)


@router.post("/session-micro-insight")
async def post_session_micro_insight(
    body: SessionMicroInsightBody,
    current_user=Depends(get_current_user),
) -> Dict[str, str]:
    """Two-sentence post-call insight; cached by session_id."""
    text = await build_session_micro_insight(body.session_id, str(current_user.id))
    return {"insight": text}


@router.get("/compare-with-peer")
async def get_compare_with_peer(
    peer_user_id: str = Query(..., min_length=8, max_length=80),
    current_user=Depends(get_current_user),
) -> Dict[str, Any]:
    """Practice-habit comparison vs another org member (cached per day)."""
    try:
        return await build_peer_comparison(str(current_user.id), peer_user_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.get("/dashboard-insight")
async def get_dashboard_insight(current_user=Depends(get_current_user)) -> Dict[str, str]:
    """Lightweight coach line for the home dashboard (deterministic; easy to swap for LLM)."""
    uid = _uid(current_user)
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=3)
    with get_db_session() as db:
        recent = (
            db.query(TrainingSession)
            .filter(TrainingSession.user_id == uid)
            .filter(TrainingSession.started_at >= cutoff)
            .count()
        )
    if recent == 0:
        return {
            "insight": "You have not practiced in the last few days. A 10-minute scenario now keeps your streak muscle warm.",
            "cta_label": "Start practice",
            "cta_url": "/training",
        }
    return {
        "insight": f"Nice — {recent} session(s) in the last 3 days. Keep mixing objection drills with full-call run-throughs.",
        "cta_label": "Training Hub",
        "cta_url": "/training",
    }
