import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.features.gamification.data import GamificationData
from app.features.gamification.dto import (
    InsightSection,
    LeaderboardInsightStats,
    LeaderboardPeerInsightRequest,
    LeaderboardPeerInsightResponse,
    LeaderboardRankInsightRequest,
    LeaderboardRankInsightResponse,
)
from app.features.gamification.leaderboard_ai import recurring_session_notes
from app.features.hatch_learning.schemas import CoachingNudgeResponse
from app.features.hatch_learning.service import HatchLearningService
from app.models.profiles import Profile

from .leaderboard_ai import generate_hatch_peer_insight_llm, generate_hatch_rank_insight_llm
from .schemas import (
    HatchFlashLearningRequest,
    HatchFlashLearningResponse,
    HatchLeaderboardRowResponse,
)
from .service import (
    _leaderboard_stats_from_row,
    assert_peer_in_cohort,
    build_flash_learning_context,
    build_hatch_leaderboard,
    build_peer_hatch_context,
    generate_flash_learning_llm,
)

router = APIRouter()
logger = logging.getLogger(__name__)


def _fetch_coaching_nudge(user_id: str):
    return HatchLearningService().get_coaching_nudge(user_id)


def has_training_activity(stats: Optional[LeaderboardInsightStats]) -> bool:
    """With nothing scored or finished there is nothing true to say, so no model call is made."""
    if stats is None:
        return False
    return (
        stats.hatch_xp > 0
        or stats.scored_sessions > 0
        or stats.modules_completed > 0
        or stats.blocks_completed > 0
    )


def team_axes(axes: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """The model echoes key names, so 'cohort' becomes 'team_average' before it sees the payload."""
    return [
        {"label": a.get("label"), "you": a.get("you"), "team_average": a.get("cohort")}
        for a in axes or []
    ]


def practice_strengths(user_id: str) -> List[str]:
    """What scorers repeatedly praised in the rep's recent practice calls."""
    sessions = GamificationData().list_scored_sessions_compact(user_id, 24)
    return recurring_session_notes(sessions, "strengths_sample", limit=6)


def _require_salesrep(user) -> None:
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == user.id).first()
        role = (prof.role or "salesrep").lower() if prof else "salesrep"
        if role not in ("salesrep", "rep"):
            raise HTTPException(status_code=403, detail="Sales rep access required")


@router.get("/leaderboard", response_model=List[HatchLeaderboardRowResponse])
async def hatch_leaderboard(current_user=Depends(get_current_user)):
    try:
        rows, _total = await run_in_threadpool(build_hatch_leaderboard, str(current_user.id))
        return rows
    except Exception:
        logger.exception("GET /api/hatch/leaderboard failed user=%s", current_user.id)
        raise HTTPException(status_code=500, detail="Could not load leaderboard rankings")


@router.post("/leaderboard/insights/rank", response_model=LeaderboardRankInsightResponse)
async def hatch_leaderboard_rank_insight(
    body: LeaderboardRankInsightRequest,
    current_user=Depends(get_current_user),
):
    rows, _total = await run_in_threadpool(build_hatch_leaderboard, str(current_user.id))
    viewer_row = next((r for r in rows if r.user_id == str(current_user.id)), None)
    stats = (
        LeaderboardInsightStats(**_leaderboard_stats_from_row(viewer_row)) if viewer_row else None
    )
    if stats is not None and not has_training_activity(stats):
        return LeaderboardRankInsightResponse(stats=stats)

    payload = {
        "viewer_id": str(current_user.id),
        "viewer_rank": body.viewer_rank,
        "viewer_xp": body.viewer_xp,
        "viewer_sessions": body.viewer_sessions,
        "viewer_avg_score": body.viewer_avg_score,
        "viewer_best_score": body.viewer_best_score,
        "viewer_streak": body.viewer_streak,
        "leading_the_board": body.leading_the_board,
        "axes": team_axes(body.axes),
        "what_went_well_in_practice": await run_in_threadpool(
            practice_strengths, str(current_user.id)
        ),
    }
    if stats:
        payload.update(
            {
                "viewer_rank": stats.rank or 0,
                "viewer_xp": stats.hatch_xp,
                "viewer_sessions": stats.modules_completed,
                "viewer_avg_score": int(round(stats.quiz_avg_score)),
                "viewer_streak": stats.streak,
                "total_modules": stats.total_modules,
                "module_completion_pct": stats.module_completion_pct,
                "blocks_completed": stats.blocks_completed,
                "scored_sessions": stats.scored_sessions,
                "leading_the_board": stats.rank == 1,
            }
        )
    raw = await generate_hatch_rank_insight_llm(payload)
    dive: List[InsightSection] = []
    for s in raw.get("deep_dive") or []:
        if isinstance(s, dict):
            dive.append(
                InsightSection(
                    title=str(s.get("title") or "Insight").strip() or "Insight",
                    body=str(s.get("body") or "").strip(),
                )
            )
    return LeaderboardRankInsightResponse(
        headline=str(raw.get("headline") or ""),
        subtitle=str(raw.get("subtitle") or ""),
        graph_annotations=list(raw.get("graph_annotations") or []),
        deep_dive=dive,
        next_actions=list(raw.get("next_actions") or []),
        stats=stats,
    )


@router.post("/leaderboard/insights/peer", response_model=LeaderboardPeerInsightResponse)
async def hatch_leaderboard_peer_insight(
    body: LeaderboardPeerInsightRequest,
    current_user=Depends(get_current_user),
):
    err = await run_in_threadpool(
        assert_peer_in_cohort, str(current_user.id), str(body.target_user_id)
    )
    if err:
        raise HTTPException(status_code=400, detail=err)

    ctx = await run_in_threadpool(
        build_peer_hatch_context, str(current_user.id), str(body.target_user_id)
    )
    if not ctx:
        raise HTTPException(status_code=404, detail="Could not load teammate highlights")
    ctx["target_what_went_well_in_practice"] = await run_in_threadpool(
        practice_strengths, str(body.target_user_id)
    )

    rows, _total = await run_in_threadpool(build_hatch_leaderboard, str(current_user.id))
    target_row = next((r for r in rows if r.user_id == str(body.target_user_id)), None)
    viewer_row = next((r for r in rows if r.user_id == str(current_user.id)), None)
    target_stats = (
        LeaderboardInsightStats(**_leaderboard_stats_from_row(target_row)) if target_row else None
    )
    viewer_stats = (
        LeaderboardInsightStats(**_leaderboard_stats_from_row(viewer_row)) if viewer_row else None
    )
    if not has_training_activity(target_stats):
        return LeaderboardPeerInsightResponse(
            target_name=str(ctx.get("target_name") or ""),
            target_rank=ctx.get("target_rank"),
            target_stats=target_stats,
            viewer_stats=viewer_stats,
        )
    raw = await generate_hatch_peer_insight_llm(ctx)
    return LeaderboardPeerInsightResponse(
        target_name=str(ctx.get("target_name") or ""),
        target_rank=ctx.get("target_rank"),
        headline=str(raw.get("headline") or ""),
        their_edge=list(raw.get("their_edge") or []),
        session_story=str(raw.get("session_story") or ""),
        your_playbook=list(raw.get("your_playbook") or []),
        bridge_the_gap=list(raw.get("bridge_the_gap") or []),
        target_stats=target_stats,
        viewer_stats=viewer_stats,
    )


@router.post("/flash-learning", response_model=HatchFlashLearningResponse)
async def hatch_flash_learning(
    body: HatchFlashLearningRequest,
    current_user=Depends(get_current_user),
):
    _require_salesrep(current_user)
    ctx = await run_in_threadpool(build_flash_learning_context, str(current_user.id))
    if not ctx:
        raise HTTPException(
            status_code=404, detail="No active Hatch enrollment or no training content found"
        )
    return await generate_flash_learning_llm(body.query.strip(), ctx)


@router.get("/coaching-nudge", response_model=CoachingNudgeResponse)
async def hatch_coaching_nudge(current_user=Depends(get_current_user)):
    _require_salesrep(current_user)
    nudge = await run_in_threadpool(_fetch_coaching_nudge, str(current_user.id))
    if not nudge:
        raise HTTPException(status_code=404, detail="No active enrollment")
    return nudge
