"""Admin "Team Calls" endpoint — org-wide practice/uploaded call list + summary.

Scoped to the admin's org team roster (reps who accepted an invite or joined via
team link — see org_rep_roster.invited_accepted_rep_clause), mirroring the Team
portal's own definition of "my team" rather than the looser any-rep-in-org filter
used by the hero-chart dashboard.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth import AuthContext, require_admin
from app.models.personas import Persona
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .calls_schemas import (
    TeamCallHighlight,
    TeamCallItem,
    TeamCallRep,
    TeamCallsDistribution,
    TeamCallsResponse,
    TeamCallsSummary,
    TeamCallsTrendPoint,
)
from .org_rep_roster import list_invited_accepted_rep_ids

router = APIRouter()

_EMPTY_RESPONSE = TeamCallsResponse(
    summary=TeamCallsSummary(distribution=TeamCallsDistribution()),
    items=[],
    total=0,
    reps=[],
)

_RETURN_TO = "/team/calls"


def _score_band(score: Optional[int]) -> str:
    if score is None:
        return "unscored"
    if score >= 80:
        return "strong"
    if score >= 60:
        return "on_track"
    return "needs_work"


def _call_title(metadata: dict, persona_name: Optional[str]) -> str:
    scenario = str((metadata or {}).get("scenario_title") or "").strip()
    persona = (persona_name or "").strip()
    if scenario and persona:
        return f"{scenario} with {persona}"
    return scenario or persona or "Practice session"


def _call_type(metadata: dict) -> str:
    return "uploaded" if (metadata or {}).get("mode") == "uploaded_call" else "practice"


def _date_cutoff(date_range: str) -> Optional[datetime]:
    now = datetime.now(timezone.utc)
    if date_range == "7d":
        return now - timedelta(days=7)
    if date_range == "30d":
        return now - timedelta(days=30)
    return None


@router.get("/calls", response_model=TeamCallsResponse)
def list_team_calls(
    search: Optional[str] = Query(None, max_length=200),
    rep_id: Optional[str] = Query(None),
    score_band: Optional[str] = Query(
        None, description="strong | on_track | needs_work | unscored"
    ),
    call_type: Optional[str] = Query(None, description="practice | uploaded"),
    date_range: str = Query("all", description="7d | 30d | all"),
    sort: str = Query("newest", description="newest | oldest | score_desc | score_asc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
) -> TeamCallsResponse:
    rep_ids = list_invited_accepted_rep_ids(db, auth.org_id)
    if not rep_ids:
        return _EMPTY_RESPONSE

    profiles = {p.id: p for p in db.query(Profile).filter(Profile.id.in_(rep_ids)).all()}

    query = (
        db.query(TrainingSession, SessionScore, Persona)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(Persona, Persona.id == TrainingSession.persona_id)
        .filter(TrainingSession.user_id.in_(rep_ids), TrainingSession.status == "completed")
    )
    cutoff = _date_cutoff(date_range)
    if cutoff is not None:
        query = query.filter(TrainingSession.started_at >= cutoff)

    rows = query.order_by(TrainingSession.started_at.desc()).limit(2000).all()

    records: list[dict] = []
    for session, score_row, persona in rows:
        profile = profiles.get(session.user_id)
        if profile is None:
            continue
        metadata = session.session_metadata or {}
        raw_score = score_row.overall_score if score_row else None
        score = int(round(float(raw_score))) if raw_score is not None else None
        occurred_at = session.completed_at or session.started_at
        records.append(
            {
                "id": str(session.id),
                "title": _call_title(metadata, persona.name if persona else None),
                "call_type": _call_type(metadata),
                "score": score,
                "score_band": _score_band(score),
                "duration_seconds": session.duration_seconds,
                "occurred_at": occurred_at,
                "rep_id": str(profile.id),
                "rep_name": profile.full_name or profile.email or "Unknown",
            }
        )

    needle = (search or "").strip().lower()
    filtered = [
        r
        for r in records
        if (not rep_id or rep_id == "all" or r["rep_id"] == rep_id)
        and (not score_band or score_band == "all" or r["score_band"] == score_band)
        and (not call_type or call_type == "all" or r["call_type"] == call_type)
        and (not needle or needle in r["title"].lower() or needle in r["rep_name"].lower())
    ]

    scored = [r["score"] for r in filtered if r["score"] is not None]
    average_score = round(sum(scored) / len(scored), 1) if scored else None
    distribution = TeamCallsDistribution(
        strong=sum(1 for r in filtered if r["score_band"] == "strong"),
        on_track=sum(1 for r in filtered if r["score_band"] == "on_track"),
        needs_work=sum(1 for r in filtered if r["score_band"] == "needs_work"),
        unscored=sum(1 for r in filtered if r["score_band"] == "unscored"),
    )

    trend_buckets: dict[str, list[int]] = {}
    for r in filtered:
        if r["score"] is None or r["occurred_at"] is None:
            continue
        day = r["occurred_at"].date().isoformat()
        trend_buckets.setdefault(day, []).append(r["score"])
    trend = [
        TeamCallsTrendPoint(date=day, average_score=round(sum(vals) / len(vals), 1))
        for day, vals in sorted(trend_buckets.items())
    ]

    by_recency = sorted(
        filtered,
        key=lambda r: r["occurred_at"] or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )
    best_record = max(
        (r for r in filtered if r["score"] is not None), key=lambda r: r["score"], default=None
    )
    latest_record = next((r for r in by_recency if r["score"] is not None), None)

    def _highlight(r: Optional[dict]) -> Optional[TeamCallHighlight]:
        if r is None:
            return None
        return TeamCallHighlight(
            id=r["id"], title=r["title"], score=r["score"], rep_name=r["rep_name"]
        )

    summary = TeamCallsSummary(
        average_score=average_score,
        total_calls=len(filtered),
        distribution=distribution,
        trend=trend,
        best=_highlight(best_record),
        latest=_highlight(latest_record),
    )

    if sort == "oldest":
        ordered = sorted(
            filtered, key=lambda r: r["occurred_at"] or datetime.min.replace(tzinfo=timezone.utc)
        )
    elif sort == "score_desc":
        ordered = sorted(filtered, key=lambda r: (r["score"] is None, -(r["score"] or 0)))
    elif sort == "score_asc":
        ordered = sorted(filtered, key=lambda r: (r["score"] is None, r["score"] or 0))
    else:
        ordered = by_recency

    start = (page - 1) * page_size
    page_rows = ordered[start : start + page_size]

    items = [
        TeamCallItem(
            id=r["id"],
            title=r["title"],
            call_type=r["call_type"],
            score=r["score"],
            score_band=r["score_band"],
            duration_seconds=r["duration_seconds"],
            occurred_at=r["occurred_at"].isoformat() if r["occurred_at"] else None,
            rep=TeamCallRep(id=r["rep_id"], name=r["rep_name"]),
            has_transcript=True,
            transcript_href=f"/training/{r['id']}/transcript",
            analysis_href=f"/training/{r['id']}/results?return_to={_RETURN_TO}",
        )
        for r in page_rows
    ]

    reps = sorted(
        (
            TeamCallRep(id=str(pid), name=p.full_name or p.email or "Unknown")
            for pid, p in profiles.items()
        ),
        key=lambda rep: rep.name.lower(),
    )

    return TeamCallsResponse(summary=summary, items=items, total=len(filtered), reps=reps)
