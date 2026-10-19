"""Analytics suite HTTP endpoints — org scoped from session, never from query.

All handlers are plain ``def`` so FastAPI runs sync SQLAlchemy work in a
threadpool and never blocks the uvicorn event loop (/health stays responsive).
"""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth import AuthContext, require_admin

from . import service
from .insight import generate_insight_card
from .schemas import (
    AssignmentsOut,
    ContentHealthOut,
    EngagementOut,
    FunnelOut,
    InsightCardOut,
    LocationComparisonOut,
    OutcomeProofOut,
    RampingOut,
    SkillGapsOut,
    TeamPerformanceOut,
    ThroughputOut,
)
from .window import DEFAULT_WINDOW, VALID_WINDOWS, parse_suite_window

router = APIRouter(tags=["Analytics Suite"])


def _window_key(window: Optional[str]) -> str:
    key = (window or DEFAULT_WINDOW).strip().lower()
    return key if key in VALID_WINDOWS else DEFAULT_WINDOW


def _org_id(auth: AuthContext) -> UUID:
    assert auth.org_id is not None
    return auth.org_id


@router.get("/insight-card", response_model=InsightCardOut)
def get_insight_card(
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    return generate_insight_card(db, org_id=_org_id(auth), user_id=auth.user_id)


@router.get("/funnel", response_model=FunnelOut)
def get_funnel(
    window: str = Query("12m", description="7d | 30d | 90d | ytd | 12m"),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    raw = (window or "12m").strip().lower()
    key = raw if raw in VALID_WINDOWS else "12m"
    rng = parse_suite_window(key)
    return service.build_funnel(db, _org_id(auth), rng, key)


@router.get("/team-performance", response_model=TeamPerformanceOut)
def get_team_performance(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_team_performance(db, _org_id(auth), rng, key)


@router.get("/ramping", response_model=RampingOut)
def get_ramping(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_ramping(db, _org_id(auth), rng, key)


@router.get("/throughput", response_model=ThroughputOut)
def get_throughput(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_throughput(db, _org_id(auth), rng, key)


@router.get("/skill-gaps", response_model=SkillGapsOut)
def get_skill_gaps(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_skill_gaps(db, _org_id(auth), rng, key)


@router.get("/outcome-proof", response_model=OutcomeProofOut)
def get_outcome_proof(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_outcome_proof(db, _org_id(auth), rng, key)


@router.get("/engagement", response_model=EngagementOut)
def get_engagement(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_engagement(db, _org_id(auth), rng, key)


@router.get("/content-health", response_model=ContentHealthOut)
def get_content_health(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_content_health(db, _org_id(auth), rng, key)


@router.get("/assignments", response_model=AssignmentsOut)
def get_assignments(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_assignments(db, _org_id(auth), rng, key)


@router.get("/location-comparison", response_model=LocationComparisonOut)
def get_location_comparison(
    window: str = Query(DEFAULT_WINDOW),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    key = _window_key(window)
    rng = parse_suite_window(key)
    return service.build_location_comparison(
        db,
        auth,
        window=rng,
        window_key=key,
    )
