"""
Scoring API Routes
"""

import asyncio
import logging
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.responses import Response

from app.config import settings
from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import Lead, Persona, SessionScore, SessionTranscript, TrainingSession

from .dto import (
    GetScoresResponse,
    ObjectionAnalysis,
    ObjectionDetail,
    PracticeGradeResponse,
    PracticeSessionDetailResponse,
    ScoreBreakdown,
    SessionScoreResponse,
    TranscriptEntry,
)
from .engine import ScoringEngine

logger = logging.getLogger(__name__)

router = APIRouter()


async def _ensure_session_owner(session_id: str, user_id: str) -> None:
    from app.features.training.data import TrainingData

    td = TrainingData()
    s = await td.get_session_by_id(session_id)
    if not s or str(s.user_id) != str(user_id):
        raise HTTPException(status_code=403, detail="Not authorized")


def _run_coaching_report_task(session_id: str, user_id: str) -> None:
    from .coaching_report import generate_and_persist_coaching_report

    try:
        asyncio.run(generate_and_persist_coaching_report(session_id, user_id))
    except Exception:
        logger.exception("coaching report job failed for session %s", session_id)


@router.post("/sessions/{session_id}/score", response_model=SessionScoreResponse)
async def score_session(session_id: str, current_user=Depends(get_current_user)):
    """
    Analyze a training session and generate performance scores.

    This endpoint:
    1. Fetches the session transcript
    2. Analyzes it using OpenAI
    3. Generates scores across multiple dimensions
    4. Saves scores to database
    5. Returns detailed feedback
    """
    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)

    scores = await engine.score_session(session_id)

    if not scores:
        raise HTTPException(status_code=404, detail="Session not found or transcript unavailable")

    return scores


@router.get("/sessions/{session_id}/scores", response_model=GetScoresResponse)
async def get_session_scores(session_id: str, current_user=Depends(get_current_user)):
    """
    Get existing scores for a session.

    Returns 200 with status "ready" and scores when available.
    Returns 200 with status "pending" when scores are not generated yet (no 404).
    """
    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)

    scores = await engine.get_session_scores(session_id)

    if not scores:
        return GetScoresResponse(status="pending", scores=None)

    return GetScoresResponse(status="ready", scores=scores)


@router.get("/leads/{lead_id}/practice-grades", response_model=List[PracticeGradeResponse])
async def get_lead_practice_grades(lead_id: str, current_user=Depends(get_current_user)):
    """
    Get all practice grades for a specific lead.

    Returns completed sessions with scores, sorted by most recent first.
    """
    try:
        from sqlalchemy.orm import joinedload

        with get_db_session() as db:
            # Get completed sessions for this lead that have scores
            sessions = (
                db.query(TrainingSession)
                .options(
                    joinedload(TrainingSession.persona),
                    joinedload(TrainingSession.scores),
                )
                .filter(
                    TrainingSession.lead_id == lead_id,
                    TrainingSession.status == "completed",
                )
                .order_by(TrainingSession.completed_at.desc())
                .all()
            )

            grades = []
            for session in sessions:
                if session.scores:
                    grades.append(
                        PracticeGradeResponse(
                            session_id=str(session.id),
                            persona_name=(session.persona.name if session.persona else "Unknown"),
                            scores={
                                "tonality": int(session.scores.tonality_score or 0),
                                "pacing": int(session.scores.pacing_score or 0),
                                "objection_handling": int(
                                    session.scores.objection_handling_score or 0
                                ),
                                "talk_listen_ratio": int(session.scores.talk_listen_ratio or 0),
                                "overall": int(session.scores.overall_score or 0),
                            },
                            completed_at=(
                                session.completed_at.isoformat() if session.completed_at else ""
                            ),
                            duration_seconds=session.duration_seconds or 0,
                        )
                    )

            return grades

    except Exception as e:
        print(f"Error fetching practice grades: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch practice grades")


@router.get("/sessions/{session_id}/detail", response_model=PracticeSessionDetailResponse)
async def get_practice_session_detail(session_id: str, current_user=Depends(get_current_user)):
    """
    Get full details of a practice session including transcript, scores, and feedback.
    """
    try:
        from sqlalchemy.orm import joinedload

        with get_db_session() as db:
            # Get session with all related data
            session = (
                db.query(TrainingSession)
                .options(
                    joinedload(TrainingSession.persona),
                    joinedload(TrainingSession.scores),
                    joinedload(TrainingSession.lead),
                    joinedload(TrainingSession.transcripts),
                )
                .filter(TrainingSession.id == session_id)
                .first()
            )

            if not session:
                raise HTTPException(status_code=404, detail="Session not found")

            if not session.scores:
                raise HTTPException(status_code=404, detail="Session has no scores yet")

            # Parse feedback JSON for objections and next_steps
            feedback = session.scores.feedback or {}
            objections_data = feedback.get(
                "objections", {"total_raised": 0, "total_overcome": 0, "details": []}
            )

            # Build objection details
            objection_details = [
                ObjectionDetail(
                    objection=d.get("objection", ""),
                    overcome=d.get("overcome", False),
                    rep_response=d.get("rep_response", ""),
                    better_response=d.get("better_response"),
                )
                for d in objections_data.get("details", [])
            ]

            # Build transcript entries
            transcript_entries = [
                TranscriptEntry(
                    speaker=t.speaker,
                    message=t.message,
                    timestamp=t.timestamp.isoformat() if t.timestamp else None,
                )
                for t in sorted(session.transcripts, key=lambda x: x.timestamp or x.created_at)
            ]

            return PracticeSessionDetailResponse(
                session_id=str(session.id),
                lead_id=str(session.lead_id) if session.lead_id else None,
                lead_name=session.lead.full_name if session.lead else None,
                persona_id=str(session.persona_id),
                persona_name=session.persona.name if session.persona else "Unknown",
                scores=ScoreBreakdown(
                    tonality=int(session.scores.tonality_score or 0),
                    pacing=int(session.scores.pacing_score or 0),
                    objection_handling=int(session.scores.objection_handling_score or 0),
                    talk_listen_ratio=int(session.scores.talk_listen_ratio or 0),
                    overall=int(session.scores.overall_score or 0),
                ),
                objections=ObjectionAnalysis(
                    total_raised=objections_data.get("total_raised", 0),
                    total_overcome=objections_data.get("total_overcome", 0),
                    details=objection_details,
                ),
                strengths=session.scores.strengths or [],
                improvements=session.scores.improvements or [],
                next_steps=feedback.get("next_steps", []),
                transcript=transcript_entries,
                duration_seconds=session.duration_seconds or 0,
                completed_at=(session.completed_at.isoformat() if session.completed_at else None),
                metrics=feedback.get("metrics", {}),
            )

    except HTTPException:
        raise
    except Exception as e:
        print(f"Error fetching session detail: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch session details")


@router.post("/sessions/{session_id}/coaching-report/generate")
async def generate_coaching_report(
    session_id: str,
    background_tasks: BackgroundTasks,
    current_user=Depends(get_current_user),
):
    await _ensure_session_owner(session_id, str(current_user.id))
    background_tasks.add_task(_run_coaching_report_task, session_id, str(current_user.id))
    return {"status": "generating", "session_id": session_id}


@router.get("/sessions/{session_id}/coaching-report")
async def get_coaching_report(session_id: str, current_user=Depends(get_current_user)):
    await _ensure_session_owner(session_id, str(current_user.id))
    with get_db_session() as db:
        sc = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
        if not sc:
            return {"status": "pending", "report": None}
        fb = dict(sc.feedback or {})
        status = fb.get("coaching_report_status") or "none"
        report = fb.get("coaching_report")
        return {"status": status, "report": report}


@router.get("/sessions/{session_id}/coaching-report/pdf")
async def download_coaching_report_pdf(session_id: str, current_user=Depends(get_current_user)):
    await _ensure_session_owner(session_id, str(current_user.id))
    with get_db_session() as db:
        sc = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
        if not sc or not (sc.feedback or {}).get("coaching_report"):
            raise HTTPException(status_code=404, detail="Report not ready")
        report = (sc.feedback or {}).get("coaching_report") or {}
        ts_row = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
        from app.models import Profile

        prof = (
            db.query(Profile).filter(Profile.id == ts_row.user_id).first() if ts_row else None
        )
        rep_name = (prof.full_name or prof.email or "Rep") if prof else "Rep"
    try:
        from .coaching_pdf import build_coaching_report_pdf

        pdf_bytes = build_coaching_report_pdf(report, rep_name)
    except Exception as e:
        logger.warning("PDF build failed: %s", e)
        raise HTTPException(status_code=500, detail="Could not build PDF") from e
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="salesnest-report-{session_id[:8]}.pdf"',
        },
    )
