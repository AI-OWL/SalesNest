"""
Endpoints the Next.js app calls that are not yet backed by full product services.
Implements safe defaults so dashboards load without 404 spam and the skill radar renders from DB when possible.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func

from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import SessionScore, TrainingSession

router = APIRouter(prefix="/api", tags=["Client compatibility"])


def _num(v: Any, default: float = 50.0) -> float:
    if v is None:
        return default
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


@router.get("/notifications/unread-count")
async def notifications_unread_count(current_user=Depends(get_current_user)):
    return {"count": 0}


@router.get("/notifications")
async def notifications_list(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    filter: str = Query("all"),
    current_user=Depends(get_current_user),
):
    return {
        "notifications": [],
        "total": 0,
        "unread_count": 0,
        "has_more": False,
    }


@router.post("/notifications/{notification_id}/read")
async def notification_mark_read(
    notification_id: str, current_user=Depends(get_current_user)
):
    return {"ok": True}


@router.delete("/notifications/{notification_id}")
async def notification_delete(notification_id: str, current_user=Depends(get_current_user)):
    return {"ok": True}


@router.post("/notifications/read-all")
async def notifications_read_all(current_user=Depends(get_current_user)):
    return {"ok": True}


@router.get("/notifications/preferences")
async def notifications_preferences_get(current_user=Depends(get_current_user)):
    return {"preferences": {}}


@router.patch("/notifications/preferences")
async def notifications_preferences_patch(current_user=Depends(get_current_user)):
    return {"ok": True, "preferences": {}}


@router.get("/confidence/me")
async def confidence_me(current_user=Depends(get_current_user)):
    """CCS widget — empty state until we persist margin/confidence aggregates per user."""
    return {
        "overall_ccs": None,
        "price_defense": 0,
        "value_clarity": 0,
        "objection_conf": 0,
        "momentum_close": 0,
        "competitor_conf": 0,
        "session_count": 0,
        "trend": None,
        "message": "Complete your first practice call to unlock your score.",
    }


@router.get("/nba/me/pending")
async def nba_me_pending(current_user=Depends(get_current_user)):
    return None


@router.post("/nba/sessions/{session_id}/generate")
async def nba_generate_session(session_id: str, current_user=Depends(get_current_user)):
    return {
        "id": "stub",
        "action_type": "general_practice",
        "action_label": "Keep practicing",
        "action_url": "/training",
        "reason": "Complete another session to unlock personalized next steps.",
        "urgency": "low",
    }


@router.post("/nba/{nba_id}/complete")
async def nba_complete(nba_id: str, current_user=Depends(get_current_user)):
    return {"ok": True}


@router.post("/nba/{nba_id}/dismiss")
async def nba_dismiss(nba_id: str, current_user=Depends(get_current_user)):
    return {"ok": True}


@router.get("/meetings")
async def meetings_list(
    status: Optional[str] = None,
    current_user=Depends(get_current_user),
):
    return []


def _daily_challenge_stub() -> Dict[str, Any]:
    tomorrow = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    ) + timedelta(days=1)
    return {
        "challenge": {
            "id": "daily-stub",
            "title": "Daily practice",
            "scenario_brief": "Run a short voice practice to build streak and XP.",
            "difficulty": 2,
            "xp_reward": 50,
            "bonus_xp_top3": 25,
            "attempts_count": 0,
            "user_attempt": None,
        },
        "resets_at": tomorrow.isoformat(),
        "leaderboard": [],
        "my_rank": None,
        "my_score": None,
        "my_xp": None,
        "total_participants": 0,
        "peers_above": [],
        "learn_tip": "Open with rapport, then clarify the prospect's priorities before pitching.",
    }


@router.get("/daily-challenge/today")
async def daily_challenge_today(current_user=Depends(get_current_user)):
    st = _daily_challenge_stub()["challenge"]
    return {
        "id": st["id"],
        "title": st["title"],
        "scenario_brief": st["scenario_brief"],
        "xp_reward": st["xp_reward"],
        "bonus_xp_top3": st["bonus_xp_top3"],
        "user_attempt": None,
    }


@router.get("/daily-challenge/current")
async def daily_challenge_current(current_user=Depends(get_current_user)):
    return await daily_challenge_today(current_user=current_user)


@router.get("/daily-challenge/dashboard")
async def daily_challenge_dashboard(current_user=Depends(get_current_user)):
    return _daily_challenge_stub()


@router.get("/daily-challenge/leaderboard")
async def daily_challenge_leaderboard(current_user=Depends(get_current_user)):
    return []


@router.post("/daily-challenge/submit")
async def daily_challenge_submit(current_user=Depends(get_current_user)):
    return {"ok": True, "recorded": False}


@router.get("/analytics/skill-radar")
async def analytics_skill_radar(current_user=Depends(get_current_user)):
    """
    Aggregate recent scored sessions into an 8-axis snapshot for the radar chart.
    """
    uid = str(current_user.id)
    neutral = {
        "empathy": 50,
        "confidence": 50,
        "objection_handling": 50,
        "clarity": 50,
        "pacing": 50,
        "active_listening": 50,
        "closing": 50,
        "rapport": 50,
        "calls_analyzed": 0,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

    with get_db_session() as db:
        row = (
            db.query(
                func.avg(SessionScore.tonality_score),
                func.avg(SessionScore.pacing_score),
                func.avg(SessionScore.objection_handling_score),
                func.avg(SessionScore.talk_listen_ratio),
                func.avg(SessionScore.overall_score),
                func.count(SessionScore.id),
            )
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .filter(TrainingSession.user_id == uid)
            .first()
        )

    if not row or not row[5] or int(row[5] or 0) == 0:
        return {"current": neutral, "previous": None, "history": [], "tips": []}

    ton, pac, obj, tlr, ovr, n = row
    ton = _num(ton)
    pac = _num(pac)
    obj = _num(obj)
    tlr = _num(tlr)
    ovr = _num(ovr)

    # Map DB axes → radar axes (heuristic blend when we only have five scores).
    current = {
        "empathy": int(max(0, min(100, ton * 0.95))),
        "confidence": int(max(0, min(100, ovr * 0.98))),
        "objection_handling": int(max(0, min(100, obj))),
        "clarity": int(max(0, min(100, ton * 0.85 + pac * 0.15))),
        "pacing": int(max(0, min(100, pac))),
        "active_listening": int(max(0, min(100, tlr))),
        "closing": int(max(0, min(100, ovr * 0.92 + obj * 0.08))),
        "rapport": int(max(0, min(100, ton * 0.90 + ovr * 0.10))),
        "calls_analyzed": int(n or 0),
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }

    return {"current": current, "previous": None, "history": [], "tips": []}


@router.get("/meeting-status-check")
async def meeting_status_check(current_user=Depends(get_current_user)):
    return {"status": "ok", "meetings": []}
