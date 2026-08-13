"""
Build gamification summary for a user — shared by /gamification/me and training dashboard.

Source of truth
---------------
XP
  Sum of `xp_events` persisted on `user_gamification.xp_total` via
  `GamificationEngine._recompute_and_persist_level`. Awards come from daily login
  (`register_login`) and scored training (`award_training_xp_from_score`).

Streak (`streak_current`)
  Consecutive UTC calendar days with *trained* activity: training XP events and/or
  Hatch module progress (`trained_dates_for_user` / `sync_voice_practice_streak`).
  Login XP alone does **not** extend the practice streak.

API contract
------------
`GET /api/gamification/me` and `POST /api/gamification/login` are the read path.
Training dashboard may *mirror* this summary but must never invent xp_total=0 on
errors (that overwrites real XP in the client).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from app.database import get_db_session
from app.features.auth.context import AuthContext
from app.features.gamification.data import GamificationData
from app.features.gamification.dto import GamificationSummary
from app.features.gamification.engine import GamificationEngine
from app.services.email_service import maybe_send_streak_at_risk_email


def streak_ends_at_iso() -> str:
    tomorrow = datetime.now(timezone.utc).date() + timedelta(days=1)
    return datetime.combine(tomorrow, datetime.min.time(), tzinfo=timezone.utc).isoformat()


def enrich_gamification_summary(
    base: GamificationSummary,
    user_id: str,
    *,
    streak_was_reset: Optional[bool] = None,
    login_result: Optional[Dict] = None,
) -> GamificationSummary:
    data = GamificationData()
    week = data.week_activity_flags_mon_sun(user_id)
    swr = streak_was_reset
    if login_result is not None and "streak_was_reset" in login_result:
        swr = bool(login_result.get("streak_was_reset"))
    return base.model_copy(
        update={
            "streak_week_days": week,
            "streak_ends_at": streak_ends_at_iso(),
            "streak_was_reset": bool(swr) if swr is not None else False,
        }
    )


def build_gamification_summary(user_id: str) -> GamificationSummary:
    """Recompute level/stats and return enriched summary (sync; call via threadpool from async routes)."""
    engine = GamificationEngine()
    with get_db_session() as db:
        engine.sync_voice_practice_streak(str(user_id), db=db)
        stats = engine._recompute_and_persist_level(str(user_id), db=db)
        xp_total = int(stats.xp_total or 0)
        level = int(stats.level or 1)
        xp_in_level = int(stats.xp_in_level or 0)
        xp_to_next = int(stats.xp_to_next or 100)
        streak_current = int(stats.streak_current or 0)
        streak_longest = int(stats.streak_longest or 0)
        last_login_date = stats.last_login_date

    data = GamificationData()
    training_stats = data.get_training_stats(str(user_id))
    rank = data.get_user_rank_by_xp(str(user_id))
    base = GamificationSummary(
        user_id=str(user_id),
        xp_total=xp_total,
        level=level,
        xp_in_level=xp_in_level,
        xp_to_next=xp_to_next,
        streak_current=streak_current,
        streak_longest=streak_longest,
        last_login_date=last_login_date,
        total_sessions=training_stats["total_sessions"],
        average_score=training_stats["average_score"],
        best_score=training_stats["best_score"],
        rank=rank,
    )
    summary = enrich_gamification_summary(base, str(user_id))
    maybe_send_streak_at_risk_email(str(user_id))
    return summary


def rank_for_org_context(user_id: str, organization_id: str | None) -> Optional[int]:
    """Team rank for invited roster reps in an org; global XP rank as fallback."""
    data = GamificationData()
    global_rank = data.get_user_rank_by_xp(str(user_id))
    if not organization_id:
        return global_rank
    team_rank = data.get_user_team_rank_by_xp(str(user_id), str(organization_id))
    if team_rank is not None:
        return team_rank
    return global_rank


def summary_cached_for_auth(auth: AuthContext) -> GamificationSummary:
    """Fast read of persisted gamification stats (no streak sync / level recompute)."""
    uid = str(auth.user_id)
    data = GamificationData()
    row = data.get_or_create_user_gamification(uid)
    base = GamificationSummary(
        user_id=uid,
        xp_total=int(row.xp_total or 0),
        level=int(row.level or 1),
        xp_in_level=int(row.xp_in_level or 0),
        xp_to_next=int(row.xp_to_next or 100),
        streak_current=int(row.streak_current or 0),
        streak_longest=int(row.streak_longest or 0),
        last_login_date=row.last_login_date,
        total_sessions=0,
        average_score=0.0,
        best_score=0,
        rank=None,
    )
    return enrich_gamification_summary(base, uid)


def summary_for_auth(auth: AuthContext) -> GamificationSummary:
    """Full gamification summary with team rank for org sales reps; global rank otherwise."""
    summary = build_gamification_summary(str(auth.user_id))
    if auth.org_id and auth.role == "salesrep":
        return summary.model_copy(
            update={"rank": rank_for_org_context(str(auth.user_id), str(auth.org_id))}
        )
    return summary


def leaderboard_org_id_for_auth(auth: AuthContext) -> str | None:
    """Org-scoped leaderboard only for sales reps; admins get the global board."""
    if auth.org_id and auth.role == "salesrep":
        return str(auth.org_id)
    return None


def leaderboard_top_rows(limit: int = 3, organization_id: str | None = None) -> List[dict]:
    """Minimal leaderboard rows for dashboard (sync). Org-scoped when organization_id is set."""
    data = GamificationData()
    raw = (
        data.list_team_leaderboard(organization_id, limit=limit)
        if organization_id
        else data.list_leaderboard(limit=limit)
    )
    out: List[dict] = []
    for i, r in enumerate(raw, start=1):
        out.append(
            {
                "user_id": r["user_id"],
                "name": r["name"],
                "xp_total": r["xp_total"],
                "rank": i,
                "streak_current": r.get("streak_current", 0),
                "total_sessions": r.get("total_sessions", 0),
            }
        )
    return out
