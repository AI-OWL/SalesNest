"""Best completed Training Hub scores keyed by scenario_id + user."""

from __future__ import annotations

from typing import Dict, Iterable, Optional, Tuple
from uuid import UUID

from app.database import get_db_session
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

CompletionKey = Tuple[str, UUID]


def _score_value(
    score: Optional[SessionScore], card: Optional[SessionReportCard]
) -> Optional[float]:
    if card is not None and card.overall_score is not None:
        return float(card.overall_score)
    if score is not None and score.overall_score is not None:
        return float(score.overall_score)
    return None


def best_completions(
    scenario_ids: Iterable[str],
    user_ids: Iterable[UUID],
) -> Dict[CompletionKey, tuple[bool, Optional[float]]]:
    ids = [str(s).strip() for s in scenario_ids if str(s).strip()]
    users = list(dict.fromkeys(user_ids))
    if not ids or not users:
        return {}

    out: Dict[CompletionKey, tuple[bool, Optional[float]]] = {}
    with get_db_session() as db:
        rows = (
            db.query(TrainingSession, SessionScore, SessionReportCard)
            .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
            .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
            .filter(
                TrainingSession.user_id.in_(users),
                TrainingSession.status == "completed",
                TrainingSession.session_metadata["scenario_id"].astext.in_(ids),
            )
            .all()
        )

    for sess, score, card in rows:
        sid = str((sess.session_metadata or {}).get("scenario_id") or "").strip()
        uid = sess.user_id
        if not sid or uid is None:
            continue
        key: CompletionKey = (sid, uid)
        val = _score_value(score, card)
        prev = out.get(key)
        if prev is None:
            out[key] = (True, val)
            continue
        prev_score = prev[1]
        if val is None:
            continue
        if prev_score is None or val > prev_score:
            out[key] = (True, val)
    return out


def apply_user_completions(user_id: UUID, cards: list) -> None:
    """Mutate playground cards with completed / best_score for this user."""
    if not cards:
        return
    try:
        recs = best_completions((c.id for c in cards), [user_id])
    except Exception:
        return
    for card in cards:
        hit = recs.get((str(card.id), user_id))
        if not hit:
            continue
        card.completed = True
        card.best_score = hit[1]
