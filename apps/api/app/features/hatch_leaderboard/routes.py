from typing import List

from fastapi import APIRouter, Depends, HTTPException
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.features.gamification.dto import (
    InsightSection,
    LeaderboardPeerInsightRequest,
    LeaderboardPeerInsightResponse,
    LeaderboardRankInsightRequest,
    LeaderboardRankInsightResponse,
)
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
    assert_peer_in_cohort,
    build_flash_learning_context,
    build_hatch_leaderboard,
    build_peer_hatch_context,
    build_practice_leaderboard_rows,
    generate_flash_learning_llm,
)

router = APIRouter()


def _fetch_coaching_nudge(user_id: str):
    return HatchLearningService().get_coaching_nudge(user_id)


def _require_salesrep(user) -> None:
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == user.id).first()
        role = (prof.role or "salesrep").lower() if prof else "salesrep"
        if role not in ("salesrep", "rep"):
            raise HTTPException(status_code=403, detail="Sales rep access required")


@router.get("/leaderboard", response_model=List[HatchLeaderboardRowResponse])
async def hatch_leaderboard(current_user=Depends(get_current_user)):
    result = await run_in_threadpool(build_hatch_leaderboard, str(current_user.id))
    if result is not None:
        rows, _total = result
        if rows:
            return rows
    # No Hatch course cohort (or empty cohort): rank by practice XP — same truth as
    # History scores and XP milestone notifications.
    return await run_in_threadpool(build_practice_leaderboard_rows, str(current_user.id))


@router.post("/leaderboard/insights/rank", response_model=LeaderboardRankInsightResponse)
async def hatch_leaderboard_rank_insight(
    body: LeaderboardRankInsightRequest,
    current_user=Depends(get_current_user),
):
    payload = {
        "viewer_id": str(current_user.id),
        "viewer_rank": body.viewer_rank,
        "viewer_xp": body.viewer_xp,
        "viewer_sessions": body.viewer_sessions,
        "viewer_avg_score": body.viewer_avg_score,
        "viewer_best_score": body.viewer_best_score,
        "viewer_streak": body.viewer_streak,
        "cohort_label": body.cohort_label,
        "leading_the_board": body.leading_the_board,
        "axes": body.axes,
    }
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
        raise HTTPException(status_code=404, detail="Could not load Hatch peer context")

    raw = await generate_hatch_peer_insight_llm(ctx)
    return LeaderboardPeerInsightResponse(
        target_name=str(ctx.get("target_name") or ""),
        target_rank=ctx.get("target_rank"),
        headline=str(raw.get("headline") or ""),
        their_edge=list(raw.get("their_edge") or []),
        session_story=str(raw.get("session_story") or ""),
        your_playbook=list(raw.get("your_playbook") or []),
        bridge_the_gap=list(raw.get("bridge_the_gap") or []),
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
