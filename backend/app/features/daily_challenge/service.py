"""
Daily challenge — deterministic scenario per UTC day, leaderboard from training_sessions metadata.
"""

from __future__ import annotations

import hashlib
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import joinedload

from app.database import get_db_session
from app.features.gamification.data import GamificationData
from app.models import Profile, TrainingSession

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


def _profile_name(db, user_id: str) -> str:
    p = db.query(Profile).filter(Profile.id == user_id).first()
    if not p:
        return "Rep"
    if p.full_name:
        return p.full_name
    if p.email:
        return p.email.split("@")[0]
    return "Rep"


def _attempts_for_day(d: date) -> List[Tuple[str, float, str]]:
    """Return list of (user_id, score, session_id) best score per user for that challenge day."""
    day_str = d.isoformat()
    best: Dict[str, Tuple[float, str]] = {}
    # Must read ORM attributes while the session is open; iterating after `with` exits
    # leaves instances detached and triggers DetachedInstanceError on lazy/expired fields.
    with get_db_session() as db:
        rows = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.status == "completed")
            .order_by(TrainingSession.completed_at.desc())
            .limit(5000)
            .all()
        )
        for ts in rows:
            meta = ts.session_metadata if isinstance(ts.session_metadata, dict) else {}
            if meta.get("daily_challenge_date") != day_str:
                continue
            uid = str(ts.user_id)
            sid = str(ts.id)
            sc = 0.0
            if ts.scores and ts.scores.overall_score is not None:
                sc = float(ts.scores.overall_score)
            if uid not in best or sc > best[uid][0]:
                best[uid] = (sc, sid)
    return [(uid, sc, sid) for uid, (sc, sid) in best.items()]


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


def leaderboard_today(limit: int = 50) -> List[Dict[str, Any]]:
    d = utc_today()
    attempts = _attempts_for_day(d)
    ranked = sorted(attempts, key=lambda x: x[1], reverse=True)[:limit]
    out: List[Dict[str, Any]] = []
    with get_db_session() as db:
        for i, (uid, score, _) in enumerate(ranked, start=1):
            name = _profile_name(db, uid)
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
    lb = leaderboard_today(10)
    ranked_full = sorted(_attempts_for_day(d), key=lambda x: x[1], reverse=True)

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
        with get_db_session() as db:
            for i, (uid, score, _) in enumerate(ranked_full[: my_rank - 1], start=1):
                name = _profile_name(db, uid)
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
