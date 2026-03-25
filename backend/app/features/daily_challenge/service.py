"""
Daily challenge — deterministic scenario per UTC day, leaderboard from training_sessions metadata.
"""

from __future__ import annotations

import hashlib
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import func, or_
from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.features.gamification.data import GamificationData
from app.models import Profile, SessionScore, TrainingSession

SCENARIOS: List[Dict[str, Any]] = [
    {
        "title": "Budget freeze pushback",
        "scenario_brief": "CFO joined late; they want to pause spend until next quarter. Keep discovery alive and secure a smaller pilot.",
        "difficulty": 4,
    },
    {
        "title": "Competitor bake-off",
        "scenario_brief": "Prospect is running a side-by-side with your top rival. Differentiate without trash-talking.",
        "difficulty": 3,
    },
    {
        "title": "Ghosting revival",
        "scenario_brief": "Deal went dark for 10 days. Re-open with value — no desperate discounting.",
        "difficulty": 3,
    },
    {
        "title": "Champion swap",
        "scenario_brief": "Your internal champion left. Re-map stakeholders and rebuild urgency.",
        "difficulty": 4,
    },
    {
        "title": "Procurement squeeze",
        "scenario_brief": "Legal wants redlines on every clause. Keep momentum without stalling the close.",
        "difficulty": 3,
    },
    {
        "title": "ROI interrogation",
        "scenario_brief": "CFO demands hard ROI in 48 hours. Quantify value with the data you have.",
        "difficulty": 4,
    },
    {
        "title": "Technical deep-dive",
        "scenario_brief": "Engineering lead challenges architecture. Earn credibility without getting lost in weeds.",
        "difficulty": 3,
    },
]


def utc_today() -> date:
    return datetime.now(timezone.utc).date()


def challenge_for_date(d: date) -> Dict[str, Any]:
    h = int(hashlib.sha256(d.isoformat().encode()).hexdigest()[:8], 16)
    idx = h % len(SCENARIOS)
    base = SCENARIOS[idx]
    return {
        "id": f"dc-{d.isoformat()}",
        "title": base["title"],
        "scenario_brief": base["scenario_brief"],
        "difficulty": base["difficulty"],
        "xp_reward": 200,
        "bonus_xp_top3": 500,
    }


def _display_name_from_profile(p: Optional[Profile]) -> str:
    if not p:
        return "Rep"
    if p.full_name:
        return p.full_name
    if p.email:
        return p.email.split("@")[0]
    return "Rep"


def _profile_names_bulk(db, user_ids: List[str]) -> Dict[str, str]:
    """One query for all display names; keys are str(user_id)."""
    if not user_ids:
        return {}
    unique = list(dict.fromkeys(user_ids))
    rows = db.query(Profile).filter(Profile.id.in_(unique)).all()
    by_id = {str(p.id): _display_name_from_profile(p) for p in rows}
    return {uid: by_id.get(uid, "Rep") for uid in unique}


def _attempts_for_day(d: date) -> List[Tuple[str, float, str]]:
    """Best score per user for the UTC challenge day, filtered in SQL (JSONB + completed_at window)."""
    day_str = d.isoformat()
    start_utc = datetime.combine(d, time.min, tzinfo=timezone.utc)
    end_utc = start_utc + timedelta(days=1)

    meta = TrainingSession.session_metadata
    dc_date = meta["daily_challenge_date"].astext
    mode_ok = or_(
        meta["mode"].astext == "daily-challenge",
        meta["mode"].astext.is_(None),
    )

    with get_db_session() as db:
        rn = (
            func.row_number()
            .over(
                partition_by=TrainingSession.user_id,
                order_by=[
                    func.coalesce(SessionScore.overall_score, 0).desc(),
                    TrainingSession.completed_at.desc().nullslast(),
                ],
            )
            .label("rn")
        )

        inner = (
            db.query(
                TrainingSession.user_id.label("uid"),
                TrainingSession.id.label("sid"),
                func.coalesce(SessionScore.overall_score, 0).label("sc"),
                rn,
            )
            .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                TrainingSession.status == "completed",
                TrainingSession.completed_at.isnot(None),
                TrainingSession.completed_at >= start_utc,
                TrainingSession.completed_at < end_utc,
                dc_date == day_str,
                mode_ok,
            )
        ).subquery()

        rows = db.query(inner.c.uid, inner.c.sc, inner.c.sid).filter(inner.c.rn == 1).all()

    out: List[Tuple[str, float, str]] = []
    for uid, sc, sid in rows:
        out.append((str(uid), float(sc or 0), str(sid)))
    return out


def get_today_payload(user_id: str) -> Dict[str, Any]:
    d = utc_today()
    ch = challenge_for_date(d)
    attempts = _attempts_for_day(d)
    user_attempt = None
    for uid, score, _ in attempts:
        if uid == user_id:
            ranked = sorted(attempts, key=lambda x: x[1], reverse=True)
            rank = next((i + 1 for i, (u, _, __) in enumerate(ranked) if u == user_id), 0)
            xp = min(150, int(round(score * 0.75))) + (50 if rank <= 3 else 0)
            user_attempt = {
                "user_id": uid,
                "rank": rank,
                "score": round(score),
                "xp_earned": xp,
            }
            break
    return {
        **ch,
        "attempts_count": len(attempts),
        "user_attempt": user_attempt,
    }


def leaderboard_today(
    limit: int = 50,
    attempts: Optional[List[Tuple[str, float, str]]] = None,
) -> List[Dict[str, Any]]:
    if attempts is None:
        attempts = _attempts_for_day(utc_today())
    ranked = sorted(attempts, key=lambda x: x[1], reverse=True)[:limit]
    uids = [uid for uid, _, _ in ranked]
    with get_db_session() as db:
        names = _profile_names_bulk(db, uids)
        out: List[Dict[str, Any]] = []
        for i, (uid, score, _) in enumerate(ranked, start=1):
            name = names.get(uid, "Rep")
            xp = min(150, int(round(score * 0.75))) + (50 if i <= 3 else 0)
            out.append(
                {
                    "user_id": uid,
                    "rank": i,
                    "display_name": name,
                    "score": round(score),
                    "xp_earned": xp,
                }
            )
    return out


def dashboard_payload(user_id: str) -> Dict[str, Any]:
    d = utc_today()
    ch = challenge_for_date(d)
    attempts = _attempts_for_day(d)
    ranked_full = sorted(attempts, key=lambda x: x[1], reverse=True)
    lb = leaderboard_today(10, attempts=attempts)

    my_rank = None
    my_score = None
    my_xp = None
    user_attempt = None
    for i, (uid, score, _) in enumerate(ranked_full, start=1):
        if uid == user_id:
            my_rank = i
            my_score = round(score)
            xp = min(150, int(round(score * 0.75))) + (50 if i <= 3 else 0)
            my_xp = xp
            user_attempt = {
                "user_id": uid,
                "rank": i,
                "score": my_score,
                "xp_earned": xp,
            }
            break

    next_reset = datetime.combine(
        d + timedelta(days=1),
        time(0, 0, 0, tzinfo=timezone.utc),
    )

    peers_above: List[Dict[str, Any]] = []
    if my_rank and my_rank > 1:
        peer_slice = ranked_full[: my_rank - 1]
        peer_uids = [uid for uid, _, _ in peer_slice]
        with get_db_session() as db:
            names = _profile_names_bulk(db, peer_uids)
            for i, (uid, score, _) in enumerate(peer_slice, start=1):
                name = names.get(uid, "Rep")
                peers_above.append(
                    {
                        "rank": i,
                        "display_name": name,
                        "score": round(score),
                        "points_ahead_of_you": max(0, round(score) - (my_score or 0)),
                    }
                )

    learn_tip = (
        "Top reps anchor on discovery before pitching. If your clarity score trails empathy, "
        "slow down and ask one more 'why' before your next recommendation."
    )

    return {
        "challenge": {
            **ch,
            "attempts_count": len(attempts),
            "user_attempt": user_attempt,
        },
        "resets_at": next_reset.isoformat(),
        "leaderboard": [
            {
                **{k: v for k, v in row.items() if k != "display_name"},
                "display_name": row["display_name"],
                "is_you": row["user_id"] == user_id,
            }
            for row in lb
        ],
        "my_rank": my_rank,
        "my_score": my_score,
        "my_xp": my_xp,
        "total_participants": len(attempts),
        "peers_above": peers_above[:5],
        "learn_tip": learn_tip,
    }


def submit_daily_challenge(user_id: str, session_id: str, score: int) -> Dict[str, Any]:
    """Ensure metadata is set and award XP once per user per UTC day."""
    d = utc_today()
    day_str = d.isoformat()
    ch = challenge_for_date(d)

    with get_db_session() as db:
        ts = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.id == session_id)
            .first()
        )
        if not ts or str(ts.user_id) != user_id:
            return {"ok": False, "detail": "Session not found"}
        meta = dict(ts.session_metadata or {})
        if meta.get("daily_challenge_date") and meta.get("daily_challenge_date") != day_str:
            return {"ok": False, "detail": "Session is for another challenge day"}
        meta["mode"] = "daily-challenge"
        meta["daily_challenge_date"] = day_str
        meta["challenge_id"] = ch["id"]
        ts.session_metadata = meta
        db.flush()

    base_xp = min(200, max(25, int(score // 2)))
    g = GamificationData()
    event_key = f"daily_challenge:{day_str}"
    created, _ = g.upsert_xp_event(
        user_id=user_id,
        event_key=event_key,
        event_type="daily_challenge",
        source_type="training_session",
        source_id=session_id,
        xp_amount=base_xp,
        metadata={"score": score, "challenge_id": ch["id"]},
    )

    ranked = sorted(_attempts_for_day(d), key=lambda x: x[1], reverse=True)
    rank = next((i + 1 for i, (u, _, __) in enumerate(ranked) if u == user_id), len(ranked))
    bonus = 500 if rank <= 3 else 0
    if rank <= 3:
        g.upsert_xp_event(
            user_id=user_id,
            event_key=f"daily_challenge_top3:{day_str}",
            event_type="daily_challenge_bonus",
            source_type="training_session",
            source_id=session_id,
            xp_amount=bonus,
            metadata={"rank": rank},
        )

    from app.features.gamification.engine import GamificationEngine

    GamificationEngine()._recompute_and_persist_level(user_id)

    total_xp = base_xp + (bonus if rank <= 3 else 0)
    return {
        "ok": True,
        "rank": rank,
        "xp_awarded": total_xp if created else 0,
    }
