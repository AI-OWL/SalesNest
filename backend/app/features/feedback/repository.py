"""Synchronous DB access for feedback + report cards (used via run_in_threadpool)."""

from __future__ import annotations

import logging
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import text

from app.database import get_db_session
from app.features.feedback.feedback_dataclasses import (
    ReportCard,
    orm_report_card_to_api_dict,
    report_card_to_api_dict,
)
from app.models.session_feedback import SessionFeedback
from app.models.session_report_cards import SessionReportCard
from app.models.training_sessions import TrainingSession

logger = logging.getLogger(__name__)

_patch_lock = threading.Lock()
_report_card_extra_columns_ready = False


def _ensure_session_report_cards_extra_columns(db) -> None:
    """
    ORM expects transcript_corrections_json + growth_insights_json.
    Add them if missing (local/Supabase DBs that have not run the SQL patch yet).
    Failures (e.g. insufficient privileges on Supabase) are swallowed so they
    don't break the main query — the columns simply remain absent and the ORM
    returns None for those fields via getattr() in orm_report_card_to_api_dict.
    """
    global _report_card_extra_columns_ready
    if _report_card_extra_columns_ready:
        return
    with _patch_lock:
        if _report_card_extra_columns_ready:
            return
        try:
            for ddl in (
                "ALTER TABLE session_report_cards ADD COLUMN IF NOT EXISTS transcript_corrections_json JSONB",
                "ALTER TABLE session_report_cards ADD COLUMN IF NOT EXISTS growth_insights_json JSONB",
            ):
                db.execute(text(ddl))
            db.commit()
            logger.info(
                "session_report_cards: ensured transcript_corrections_json + growth_insights_json exist"
            )
        except Exception as exc:
            # Insufficient privileges (Supabase) or column already exists — safe to ignore.
            # The ORM model uses getattr() with None fallbacks, so queries still work.
            db.rollback()
            logger.warning(
                "session_report_cards: could not add extra columns (will continue): %s", exc
            )
        finally:
            # Mark ready regardless so we don't retry on every request.
            _report_card_extra_columns_ready = True


def _parse_uuid(s: str) -> uuid.UUID:
    return uuid.UUID(str(s).strip())


def fetch_report_card_sync(session_id: str) -> Optional[dict]:
    """Return the report card as a serialized dict, or None if not found.

    The ORM row is converted to a plain dict *inside* the active session so that
    no SQLAlchemy-bound instance ever escapes the session context.  This prevents
    the "Instance is not bound to a Session" error that occurs when expire_on_commit
    marks attributes as expired before the detached object is accessed by the caller.
    """
    sid = _parse_uuid(session_id)
    with get_db_session() as db:
        _ensure_session_report_cards_extra_columns(db)
        row = db.query(SessionReportCard).filter(SessionReportCard.session_id == sid).first()
        if row is None:
            return None
        return orm_report_card_to_api_dict(row)


def get_previous_overall_score_sync(user_id: str, exclude_session_id: str) -> Optional[int]:
    uid = _parse_uuid(user_id)
    ex = _parse_uuid(exclude_session_id)
    with get_db_session() as db:
        _ensure_session_report_cards_extra_columns(db)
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
        _ensure_session_report_cards_extra_columns(db)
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
            transcript_corrections_json=payload.get("transcript_corrections") or None,
            growth_insights_json=payload.get("growth_insights") or None,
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
