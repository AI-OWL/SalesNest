"""Canonical XP — never drop a known total because one ledger is empty."""

from __future__ import annotations

from collections import defaultdict
from typing import Dict, Iterable
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import SessionReportCard, SessionScore, TrainingSession, UserGamification, XpEvent


def coerce_user_uuid(user_id: object) -> UUID:
    if isinstance(user_id, UUID):
        return user_id
    return UUID(str(user_id).strip())


def xp_from_overall_score(overall: object) -> int:
    """Same formula as awarding XP after a scored practice call."""
    try:
        score = float(overall or 0)
    except (TypeError, ValueError):
        score = 0.0
    return min(150, max(0, int(round(score * 0.75))))


# Hatch module pass floor matches leaderboard heuristic (~100 XP / module).
HATCH_MODULE_BASE_XP = 100
_HATCH_DIFFICULTY_MULTIPLIER = {
    "beginner": 1.0,
    "easy": 1.0,
    "intermediate": 1.15,
    "medium": 1.15,
    "advanced": 1.3,
    "hard": 1.3,
}


def xp_from_hatch_module_pass(
    *,
    difficulty: object = None,
    module_score: object = None,
    base: int = HATCH_MODULE_BASE_XP,
) -> int:
    """XP for clearing a Hatch module (knowledge drills + voice cert).

    Difficulty scales the base; a strong module_score adds a small bonus (cap +25).
    """
    key = str(difficulty or "intermediate").strip().lower()
    mult = _HATCH_DIFFICULTY_MULTIPLIER.get(key, 1.15)
    amount = float(base) * mult
    try:
        score = float(module_score) if module_score is not None else None
    except (TypeError, ValueError):
        score = None
    if score is not None and score >= 80:
        # 80 → +0, 100 → +25
        amount += max(0.0, min(25.0, (score - 80.0) * 1.25))
    return max(0, int(round(amount)))


def xp_from_objections_overcome(overcome: object, *, per: int = 15, cap: int = 45) -> int:
    """Bonus XP when the rep progresses past buyer objections (reward forward motion)."""
    try:
        n = int(overcome or 0)
    except (TypeError, ValueError):
        n = 0
    if n <= 0:
        return 0
    return min(cap, max(0, n * per))


def resolve_xp_total(
    *,
    ledger: int = 0,
    persisted: int = 0,
    from_scores: int = 0,
) -> int:
    """Pick the highest complete total. An empty xp_events table must not zero a real balance."""
    return max(int(ledger or 0), int(persisted or 0), int(from_scores or 0))


def _uuid_int_map(rows: Iterable) -> Dict[UUID, int]:
    out: Dict[UUID, int] = {}
    for user_id, amount in rows:
        if user_id is None:
            continue
        try:
            uid = coerce_user_uuid(user_id)
        except ValueError:
            continue
        out[uid] = int(amount or 0)
    return out


def xp_totals_for_users(db: Session, user_ids: Iterable[object]) -> Dict[UUID, int]:
    """Batch canonical XP for leaderboards and summaries."""
    uids: list[UUID] = []
    seen: set[UUID] = set()
    for raw in user_ids:
        if raw is None:
            continue
        try:
            uid = coerce_user_uuid(raw)
        except ValueError:
            continue
        if uid in seen:
            continue
        seen.add(uid)
        uids.append(uid)
    if not uids:
        return {}

    persisted = _uuid_int_map(
        db.query(UserGamification.user_id, UserGamification.xp_total)
        .filter(UserGamification.user_id.in_(uids))
        .all()
    )
    ledger = _uuid_int_map(
        db.query(XpEvent.user_id, func.coalesce(func.sum(XpEvent.xp_amount), 0))
        .filter(XpEvent.user_id.in_(uids))
        .group_by(XpEvent.user_id)
        .all()
    )
    from_scores: Dict[UUID, int] = defaultdict(int)
    scored_session_ids: set[UUID] = set()
    # Count any scored practice row — status often stays in_progress after hang-up.
    score_rows = (
        db.query(TrainingSession.id, TrainingSession.user_id, SessionScore.overall_score)
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(uids),
            TrainingSession.status != "abandoned",
            SessionScore.overall_score.isnot(None),
        )
        .all()
    )
    for sid, raw_uid, overall in score_rows:
        try:
            uid = coerce_user_uuid(raw_uid)
        except ValueError:
            continue
        from_scores[uid] += xp_from_overall_score(overall)
        if sid is not None:
            scored_session_ids.add(sid)

    card_rows = (
        db.query(TrainingSession.id, TrainingSession.user_id, SessionReportCard.overall_score)
        .join(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(uids),
            TrainingSession.status != "abandoned",
            SessionReportCard.overall_score.isnot(None),
        )
        .all()
    )
    for sid, raw_uid, overall in card_rows:
        if sid in scored_session_ids:
            continue
        try:
            uid = coerce_user_uuid(raw_uid)
        except ValueError:
            continue
        from_scores[uid] += xp_from_overall_score(overall)

    return {
        uid: resolve_xp_total(
            ledger=ledger.get(uid, 0),
            persisted=persisted.get(uid, 0),
            from_scores=from_scores.get(uid, 0),
        )
        for uid in uids
    }


def xp_total_for_user(db: Session, user_id: object) -> int:
    uid = coerce_user_uuid(user_id)
    return xp_totals_for_users(db, [uid]).get(uid, 0)
