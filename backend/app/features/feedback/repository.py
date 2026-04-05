"""Synchronous DB access for feedback + report cards (used via run_in_threadpool)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from app.database import get_db_session
from app.features.feedback.feedback_dataclasses import ReportCard, report_card_to_api_dict
from app.models.session_feedback import SessionFeedback
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession


def _parse_uuid(s: str) -> uuid.UUID:
    return uuid.UUID(str(s).strip())


def fetch_report_card_sync(session_id: str) -> Optional[SessionReportCard]:
    sid = _parse_uuid(session_id)
    with get_db_session() as db:
        return db.query(SessionReportCard).filter(SessionReportCard.session_id == sid).first()


def get_previous_overall_score_sync(user_id: str, exclude_session_id: str) -> Optional[int]:
    uid = _parse_uuid(user_id)
    ex = _parse_uuid(exclude_session_id)
    with get_db_session() as db:
        row = (
            db.query(SessionReportCard)
            .filter(SessionReportCard.user_id == uid)
            .filter(SessionReportCard.session_id != ex)
            .order_by(SessionReportCard.generated_at.desc())
            .first()
        )
        return int(row.overall_score) if row else None


def save_report_card_sync(card: ReportCard, user_id: str) -> None:
    uid = _parse_uuid(user_id)
    sid = _parse_uuid(card.session_id)
    payload = report_card_to_api_dict(card)
    with get_db_session() as db:
        existing = db.query(SessionReportCard).filter(SessionReportCard.session_id == sid).first()
        if existing:
            return
        row = SessionReportCard(
            id=uuid.uuid4(),
            session_id=sid,
            user_id=uid,
            generated_at=(
                card.generated_at.replace(tzinfo=timezone.utc)
                if card.generated_at.tzinfo is None
                else card.generated_at
            ),
            scenario_title=card.scenario_title[:512],
            persona_name=card.persona_name[:512],
            difficulty=(card.difficulty or "medium")[:64],
            duration_seconds=int(card.duration_seconds),
            total_turns=int(card.total_turns),
            overall_score=int(card.overall_score),
            overall_grade=card.overall_grade[:8],
            headline=card.headline[:512],
            summary_paragraph=card.summary_paragraph,
            metrics_json=payload["metrics"],
            highlights_json=payload["highlights"] or None,
            talk_listen_ratio=card.talk_listen_ratio,
            average_response_time_seconds=card.average_response_time_seconds,
            filler_word_count=card.filler_word_count,
            questions_asked=card.questions_asked,
            persona_trust_arc_json=card.persona_trust_arc or None,
            previous_score=card.previous_score,
            score_delta=card.score_delta,
            priority_coaching_points_json=card.priority_coaching_points or None,
            recommended_next_scenario_id=card.recommended_next_scenario_id,
            recommended_next_scenario_title=(
                card.recommended_next_scenario_title[:512]
                if card.recommended_next_scenario_title
                else None
            ),
        )
        db.add(row)


def insert_feedback_sync(
    session_id: str,
    user_id: str,
    body: dict[str, Any],
) -> str:
    fid = uuid.uuid4()
    sid = _parse_uuid(session_id)
    uid = _parse_uuid(user_id)
    skills = body.get("skills_practiced")
    if skills is not None and not isinstance(skills, list):
        skills = []
    row = SessionFeedback(
        id=fid,
        session_id=sid,
        user_id=uid,
        submitted_at=datetime.now(timezone.utc),
        overall_rating=body.get("overall_rating"),
        ai_realisticness=body.get("ai_realisticness"),
        difficulty_felt=body.get("difficulty_felt"),
        improvement_suggestion=body.get("improvement_suggestion"),
        would_recommend=body.get("would_recommend"),
        voice_quality_rating=body.get("voice_quality_rating"),
        skills_practiced=skills,
        session_mood=body.get("session_mood"),
    )
    with get_db_session() as db:
        db.add(row)
    return str(fid)


def get_training_session_owner_sync(session_id: str) -> Optional[tuple[str, dict]]:
    """Returns (user_id_str, session_metadata_dict) if session exists."""
    sid = _parse_uuid(session_id)
    with get_db_session() as db:
        s = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
        if not s:
            return None
        meta = s.session_metadata if isinstance(s.session_metadata, dict) else {}
        return (str(s.user_id), meta)


def get_session_score_snapshot_sync(session_id: str) -> Optional[dict[str, Any]]:
    """Return normalized score dimensions when a SessionScore row exists."""
    sid = _parse_uuid(session_id)
    with get_db_session() as db:
        r = db.query(SessionScore).filter(SessionScore.session_id == sid).first()
        if not r:
            return None
        return {
            "tonality": float(r.tonality_score or 0),
            "pacing": float(r.pacing_score or 0),
            "objection_handling": float(r.objection_handling_score or 0),
            "talk_listen_ratio": float(r.talk_listen_ratio or 0),
            "overall": float(r.overall_score or 0),
        }
