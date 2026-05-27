"""Company DNA + coaching context for Phase 2 orchestrator."""

from __future__ import annotations

from typing import Any, Dict
from uuid import UUID

from sqlalchemy import desc, func

from app.database import get_db_session
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession
from app.services.llm_context import build_dna_context


def build_org_intelligence_context(organization_id: UUID) -> Dict[str, Any]:
    """Text + structured coaching snapshot for multi-agent prompts."""
    summary = build_dna_context(str(organization_id))
    coaching = _coaching_snapshot(organization_id)
    return {
        "company_dna_summary": summary,
        "coaching_insights": coaching,
    }


def _coaching_snapshot(organization_id: UUID) -> Dict[str, Any]:
    """Recent rep drill scores to ground curriculum drafting."""
    with get_db_session() as db:
        rows = (
            db.query(
                HatchModule.title,
                func.avg(HatchModuleProgress.assessment_quiz_score).label("avg_quiz"),
                func.avg(HatchModuleProgress.milestone_call_score).label("avg_call"),
            )
            .join(HatchModule, HatchModule.id == HatchModuleProgress.module_id)
            .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
            .filter(HatchEnrollment.organization_id == organization_id)
            .group_by(HatchModule.id, HatchModule.title)
            .order_by(func.avg(HatchModuleProgress.assessment_quiz_score).asc().nullsfirst())
            .limit(8)
            .all()
        )

    low_modules = []
    for title, avg_quiz, avg_call in rows:
        quiz = float(avg_quiz) if avg_quiz is not None else None
        call = float(avg_call) if avg_call is not None else None
        scores = [s for s in (quiz, call) if s is not None]
        if not scores:
            continue
        avg = sum(scores) / len(scores)
        if avg < 75:
            low_modules.append(
                {
                    "module_title": title,
                    "avg_score": round(avg, 1),
                    "avg_quiz_score": quiz,
                    "avg_call_score": call,
                }
            )

    training_rows = _low_scoring_training_sessions(organization_id)

    return {
        "low_scoring_modules": low_modules,
        "module_count_sampled": len(rows),
        "low_scoring_training_sessions": training_rows,
    }


def _low_scoring_training_sessions(organization_id: UUID) -> list[dict[str, Any]]:
    """Recent voice practice sessions with weak overall scores (org-scoped)."""
    with get_db_session() as db:
        rows = (
            db.query(
                TrainingSession.id,
                TrainingSession.session_type,
                TrainingSession.completed_at,
                SessionScore.overall_score,
                SessionScore.objection_handling_score,
            )
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .join(Profile, Profile.id == TrainingSession.user_id)
            .filter(
                Profile.organization_id == organization_id,
                TrainingSession.status == "completed",
            )
            .order_by(desc(TrainingSession.completed_at).nullslast())
            .limit(40)
            .all()
        )

    weak: list[dict[str, Any]] = []
    for session_id, session_type, completed_at, overall, objection in rows:
        scores = [float(s) for s in (overall, objection) if s is not None]
        if not scores:
            continue
        avg = sum(scores) / len(scores)
        if avg < 75:
            weak.append(
                {
                    "session_id": str(session_id),
                    "session_type": session_type,
                    "completed_at": completed_at.isoformat() if completed_at else None,
                    "overall_score": float(overall) if overall is not None else None,
                    "objection_handling_score": float(objection) if objection is not None else None,
                    "avg_score": round(avg, 1),
                }
            )
    return weak[:8]
