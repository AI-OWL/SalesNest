"""
Assemble a portable JSON bundle of user-owned data for GDPR-style export / download.

Queries tolerate missing tables (migrations not applied on all environments) by returning
empty sections after rollback.
"""

from __future__ import annotations

import logging
import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Callable, Dict, List, TypeVar

from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.inspection import inspect
from sqlalchemy.orm import Session

from app.models import (
    AIAnalysis,
    Lead,
    ManagerFeedback,
    Persona,
    Profile,
    ScoutingReport,
    SessionFeedback,
    SessionReportCard,
    SessionScore,
    SessionTranscript,
    SkillScore,
    TrainingSession,
    UserAchievement,
    UserGamification,
    XpEvent,
)

logger = logging.getLogger(__name__)

T = TypeVar("T")


def _json_safe(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(x) for x in value]
    return value


def _orm_columns_dict(instance: Any) -> Dict[str, Any]:
    if instance is None:
        return {}
    mapper = inspect(instance).mapper
    out: Dict[str, Any] = {}
    for attr in mapper.column_attrs:
        out[attr.key] = _json_safe(getattr(instance, attr.key))
    return out


def _safe_run(db: Session, label: str, thunk: Callable[[], T], default: T) -> T:
    try:
        return thunk()
    except (ProgrammingError, OperationalError) as e:
        db.rollback()
        logger.warning("Export skipped %s (table missing or DB error): %s", label, e)
        return default


def build_user_data_export(db: Session, user_id: uuid.UUID) -> Dict[str, Any]:
    profile = db.query(Profile).filter(Profile.id == user_id).first()

    sessions = (
        db.query(TrainingSession)
        .filter(TrainingSession.user_id == user_id)
        .order_by(TrainingSession.created_at.desc())
        .all()
    )

    persona_ids: set[uuid.UUID] = set()
    training_sessions_out: List[Dict[str, Any]] = []
    for s in sessions:
        if s.persona_id:
            persona_ids.add(s.persona_id)

        transcripts = _safe_run(
            db,
            "session_transcripts",
            lambda: db.query(SessionTranscript)
            .filter(SessionTranscript.session_id == s.id)
            .order_by(SessionTranscript.timestamp.asc())
            .all(),
            [],
        )
        score = _safe_run(
            db,
            "session_scores",
            lambda: db.query(SessionScore).filter(SessionScore.session_id == s.id).first(),
            None,
        )

        training_sessions_out.append(
            {
                "session": _orm_columns_dict(s),
                "transcripts": [_orm_columns_dict(t) for t in transcripts],
                "score": _orm_columns_dict(score) if score else None,
            }
        )

    leads = db.query(Lead).filter(Lead.user_id == user_id).order_by(Lead.created_at.desc()).all()
    leads_out: List[Dict[str, Any]] = []
    for lead in leads:
        row: Dict[str, Any] = {"lead": _orm_columns_dict(lead)}
        sr = _safe_run(
            db,
            "scouting_reports",
            lambda: db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead.id).first(),
            None,
        )
        row["scouting_report"] = _orm_columns_dict(sr) if sr else None
        leads_out.append(row)

    personas_out: List[Dict[str, Any]] = []
    for pid in sorted(persona_ids, key=lambda x: str(x)):
        p = db.query(Persona).filter(Persona.id == pid).first()
        if p:
            personas_out.append(_orm_columns_dict(p))

    skill_scores = _safe_run(
        db,
        "skill_scores",
        lambda: db.query(SkillScore)
        .filter(SkillScore.rep_id == user_id)
        .order_by(SkillScore.updated_at.desc())
        .all(),
        [],
    )

    gam = _safe_run(
        db,
        "user_gamification",
        lambda: db.query(UserGamification).filter(UserGamification.user_id == user_id).first(),
        None,
    )

    session_feedback = _safe_run(
        db,
        "session_feedback",
        lambda: db.query(SessionFeedback)
        .filter(SessionFeedback.user_id == user_id)
        .order_by(SessionFeedback.submitted_at.desc())
        .all(),
        [],
    )

    report_cards = _safe_run(
        db,
        "session_report_cards",
        lambda: db.query(SessionReportCard)
        .filter(SessionReportCard.user_id == user_id)
        .order_by(SessionReportCard.generated_at.desc())
        .all(),
        [],
    )

    ai_analyses = _safe_run(
        db,
        "ai_analyses",
        lambda: db.query(AIAnalysis)
        .filter(AIAnalysis.rep_id == user_id)
        .order_by(AIAnalysis.created_at.desc())
        .all(),
        [],
    )

    mgr_fb = _safe_run(
        db,
        "manager_feedbacks",
        lambda: db.query(ManagerFeedback)
        .filter(ManagerFeedback.rep_id == user_id)
        .order_by(ManagerFeedback.created_at.desc())
        .all(),
        [],
    )

    xp_events = _safe_run(
        db,
        "xp_events",
        lambda: db.query(XpEvent)
        .filter(XpEvent.user_id == user_id)
        .order_by(XpEvent.created_at.desc())
        .all(),
        [],
    )

    user_achievements = _safe_run(
        db,
        "user_achievements",
        lambda: db.query(UserAchievement)
        .filter(UserAchievement.user_id == user_id)
        .order_by(UserAchievement.updated_at.desc())
        .all(),
        [],
    )

    return {
        "profile": _orm_columns_dict(profile) if profile else None,
        "training_sessions": training_sessions_out,
        "leads": leads_out,
        "personas_referenced_in_training": personas_out,
        "skill_scores": [_orm_columns_dict(x) for x in skill_scores],
        "user_gamification": _orm_columns_dict(gam) if gam else None,
        "session_feedback": [_orm_columns_dict(x) for x in session_feedback],
        "session_report_cards": [_orm_columns_dict(x) for x in report_cards],
        "ai_analyses": [_orm_columns_dict(x) for x in ai_analyses],
        "manager_feedbacks_received": [_orm_columns_dict(x) for x in mgr_fb],
        "xp_events": [_orm_columns_dict(x) for x in xp_events],
        "user_achievements": [_orm_columns_dict(x) for x in user_achievements],
    }
